import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Bid } from '../models/Bid.js';
import { Crop } from '../models/Crop.js';
import { Order } from '../models/Order.js';
import { createAndEmitNotification } from '../services/notification.service.js';
import { AppError } from '../utils/AppError.js';

export const isCropAvailableForBidding = (crop) => {
  if (!crop) return false;
  const statusOpen = crop.status === 'active' || crop.status === 'in_negotiation';
  const notExpired = new Date(crop.biddingEndTime).getTime() > Date.now();
  return statusOpen && notExpired;
};

export const placeBid = asyncHandler(async (req, res, next) => {
  const { cropId, bidAmount, quantity, message = '' } = req.body || {};

  if (!cropId || !mongoose.isValidObjectId(cropId)) {
    return next(new AppError('Valid cropId is required.', 400));
  }

  const parsedAmount = Number(bidAmount);
  const parsedQuantity = Number(quantity);

  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return next(new AppError('Bid amount must be a positive number greater than 0.', 400));
  }

  if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
    return next(new AppError('Bid quantity must be a positive number greater than 0.', 400));
  }

  const crop = await Crop.findById(cropId);
  if (!crop) {
    return next(new AppError('Crop listing not found.', 404));
  }

  if (crop.status !== 'active' && crop.status !== 'in_negotiation') {
    return next(
      new AppError(
        `Cannot place bid. This crop listing is currently ${crop.status}.`,
        400
      )
    );
  }

  if (new Date(crop.biddingEndTime).getTime() <= Date.now()) {
    return next(
      new AppError(
        'Cannot place bid. The bidding deadline for this crop has expired.',
        400
      )
    );
  }

  const existingAcceptedBid = await Bid.findOne({
    cropId: crop._id,
    status: 'accepted',
  }).select('_id');

  if (existingAcceptedBid) {
    return next(
      new AppError(
        'Bidding is closed because an offer has already been accepted for this crop.',
        400
      )
    );
  }

  if (parsedQuantity !== crop.quantity) {
    return next(
      new AppError(
        `Full-lot bidding is required. Bid quantity must equal the entire available quantity (${crop.quantity} ${crop.unit}).`,
        400
      )
    );
  }

  const existingPendingBid = await Bid.findOne({
    cropId: crop._id,
    buyerId: req.user._id,
    status: 'pending',
  }).select('_id');

  if (existingPendingBid) {
    return next(
      new AppError('You already have a pending bid for this crop listing.', 409)
    );
  }

  let bid;
  try {
    bid = await Bid.create({
      cropId: crop._id,
      buyerId: req.user._id,
      farmerId: crop.farmerId,
      bidAmount: parsedAmount,
      quantity: parsedQuantity,
      message: typeof message === 'string' ? message.trim() : '',
    });
  } catch (error) {
    if (error?.code === 11000) {
      return next(
        new AppError('You already have a pending bid for this crop listing.', 409)
      );
    }
    throw error;
  }

  const populatedBid = await Bid.findById(bid._id)
    .populate('cropId', 'cropName category unit expectedPrice location status biddingEndTime')
    .populate('farmerId', 'name address phone');

  await createAndEmitNotification({
    recipientId: crop.farmerId,
    recipientRole: 'farmer',
    type: 'new_bid',
    title: 'New buyer bid',
    message: `A buyer bid ₹${parsedAmount.toLocaleString('en-IN')}/${crop.unit} for ${crop.cropName}.`,
    relatedEntityType: 'bid',
    relatedEntityId: bid._id,
    idempotencyKey: `bid:${bid._id}:new_bid:${crop.farmerId}`,
  });

  return res.status(201).json({
    success: true,
    message: 'Your full-lot bid has been placed successfully.',
    data: {
      bid: populatedBid,
    },
  });
});

export const getMyBids = asyncHandler(async (req, res) => {
  const bids = await Bid.find({ buyerId: req.user._id })
    .populate('cropId', 'cropName category unit expectedPrice location images status biddingEndTime')
    .populate('farmerId', 'name address phone')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    count: bids.length,
    data: {
      bids,
    },
  });
});

export const getFarmerBids = asyncHandler(async (req, res) => {
  const bids = await Bid.find({ farmerId: req.user._id })
    .populate('cropId', 'cropName unit expectedPrice status')
    .populate('buyerId', 'name email phone address')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    count: bids.length,
    data: {
      bids,
    },
  });
});

export const respondToBid = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError('Invalid bid ID format.', 400));
  }

  if (!['accepted', 'rejected'].includes(status)) {
    return next(new AppError('Status must be accepted or rejected.', 400));
  }

  if (status === 'rejected') {
    const bid = await Bid.findById(id);
    if (!bid) {
      return next(new AppError('Bid not found.', 404));
    }

    if (bid.farmerId.toString() !== req.user._id.toString()) {
      return next(
        new AppError('Only the crop owner can accept or reject this bid.', 403)
      );
    }

    if (bid.status !== 'pending') {
      return next(
        new AppError(`Cannot reject a bid that is already ${bid.status}.`, 400)
      );
    }

    bid.status = 'rejected';
    await bid.save();
    await createAndEmitNotification({
      recipientId: bid.buyerId,
      recipientRole: 'buyer',
      type: 'bid_rejected',
      title: 'Bid not accepted',
      message: 'Your bid was rejected by the farmer.',
      relatedEntityType: 'bid',
      relatedEntityId: bid._id,
      idempotencyKey: `bid:${bid._id}:bid_rejected:${bid.buyerId}`,
    });

    return res.status(200).json({
      success: true,
      message: 'Bid rejected successfully.',
      data: {
        bid,
        order: null,
        rejectedCount: 0,
      },
    });
  }

  const session = await mongoose.startSession();
  let txResult = null;
  let rejectedBidRecipients = [];

  try {
    await session.withTransaction(async () => {
      rejectedBidRecipients = [];
      const bid = await Bid.findById(id).session(session);
      if (!bid) {
        throw new AppError('Bid not found.', 404);
      }

      if (bid.farmerId.toString() !== req.user._id.toString()) {
        throw new AppError(
          'Only the crop owner can accept or reject this bid.',
          403
        );
      }

      if (bid.status !== 'pending') {
        throw new AppError(
          `Cannot accept a bid that is already ${bid.status}.`,
          400
        );
      }

      const crop = await Crop.findById(bid.cropId).session(session);
      if (!crop) {
        throw new AppError('Associated crop listing not found.', 404);
      }

      if (crop.status !== 'active' && crop.status !== 'in_negotiation') {
        throw new AppError(
          `Cannot accept bid because the crop listing is ${crop.status}.`,
          400
        );
      }

      if (new Date(crop.biddingEndTime).getTime() <= Date.now()) {
        throw new AppError(
          'Cannot accept bid because the crop listing bidding deadline has expired.',
          409
        );
      }

      if (bid.quantity !== crop.quantity) {
        throw new AppError(
          'Cannot accept bid because its quantity no longer matches the full crop lot.',
          409
        );
      }

      const existingAcceptedBid = await Bid.findOne({
        cropId: crop._id,
        status: 'accepted',
      })
        .select('_id')
        .session(session);

      if (existingAcceptedBid) {
        throw new AppError(
          'An offer has already been accepted for this crop listing.',
          409
        );
      }

      const claimedCrop = await Crop.findOneAndUpdate(
        {
          _id: crop._id,
          status: { $in: ['active', 'in_negotiation'] },
          quantity: bid.quantity,
          biddingEndTime: { $gt: new Date() },
        },
        { $set: { status: 'sold' } },
        { returnDocument: 'after', session }
      );

      if (!claimedCrop) {
        throw new AppError(
          'This crop listing is no longer available for acceptance.',
          409
        );
      }

      const updatedBid = await Bid.findOneAndUpdate(
        { _id: bid._id, status: 'pending' },
        { $set: { status: 'accepted' } },
        { returnDocument: 'after', session }
      );

      if (!updatedBid) {
        throw new AppError(
          'Bid could not be accepted because its status has changed.',
          409
        );
      }

      const siblingBids = await Bid.find(
        {
          cropId: crop._id,
          _id: { $ne: updatedBid._id },
          status: 'pending',
        },
        { _id: 1, buyerId: 1 }
      ).session(session);
      const rejectResult = await Bid.updateMany(
        {
          cropId: crop._id,
          _id: { $ne: updatedBid._id },
          status: 'pending',
        },
        { $set: { status: 'rejected' } },
        { session }
      );
      rejectedBidRecipients = siblingBids.map((siblingBid) => ({
        bidId: siblingBid._id,
        buyerId: siblingBid.buyerId,
      }));

      const agreedPrice = updatedBid.bidAmount;
      const quantity = updatedBid.quantity;
      const totalAmount = Number((quantity * agreedPrice).toFixed(2));

      const [order] = await Order.create(
        [
          {
            cropId: crop._id,
            bidId: updatedBid._id,
            farmerId: updatedBid.farmerId,
            buyerId: updatedBid.buyerId,
            quantity,
            unit: claimedCrop.unit,
            agreedPrice,
            totalAmount,
            status: 'confirmed',
            paymentStatus: 'pending',
            statusHistory: [
              {
                status: 'confirmed',
                changedAt: new Date(),
                changedBy: updatedBid.farmerId,
              },
            ],
          },
        ],
        { session }
      );

      txResult = {
        bid: updatedBid,
        order,
        rejectedCount: rejectResult.modifiedCount || 0,
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    if (error?.code === 11000) {
      return next(
        new AppError(
          'An order has already been created for this crop listing.',
          409
        )
      );
    }
    if (
      error?.code === 112 ||
      error?.hasErrorLabel?.('TransientTransactionError')
    ) {
      return next(
        new AppError(
          'Concurrent bid acceptance conflict. Please refresh and try again.',
          409
        )
      );
    }
    return next(error);
  } finally {
    await session.endSession();
  }

  await createAndEmitNotification({
    recipientId: txResult.bid.buyerId,
    recipientRole: 'buyer',
    type: 'bid_accepted',
    title: 'Bid accepted',
    message: 'Your bid was accepted. Your crop order is ready to review.',
    relatedEntityType: 'bid',
    relatedEntityId: txResult.bid._id,
    idempotencyKey: `bid:${txResult.bid._id}:bid_accepted:${txResult.bid.buyerId}`,
  });
  for (const recipient of rejectedBidRecipients) {
    await createAndEmitNotification({
      recipientId: recipient.buyerId,
      recipientRole: 'buyer',
      type: 'bid_rejected',
      title: 'Bid not accepted',
      message: 'Another bid was accepted for this crop, so your pending bid was rejected.',
      relatedEntityType: 'bid',
      relatedEntityId: recipient.bidId,
      idempotencyKey: `bid:${recipient.bidId}:bid_rejected:${recipient.buyerId}`,
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Bid accepted and order confirmed.',
    data: txResult,
  });
});
