import { Crop } from '../models/Crop.js';
import { User } from '../models/User.js';

export const seedDefaultUsers = async (options = {}) => {
  const adminPassword = options.adminPassword || process.env.SEED_ADMIN_PASSWORD;
  const farmerPassword = options.farmerPassword || process.env.SEED_FARMER_PASSWORD;
  const buyerPassword = options.buyerPassword || process.env.SEED_BUYER_PASSWORD;

  const accounts = [
    adminPassword && {
      name: 'Aarav Sharma',
      email: 'admin@cropbridge.ag',
      password: adminPassword,
      phone: '+91 98000 10001',
      address: 'CropBridge HQ, Bengaluru, Karnataka',
      role: 'admin',
    },
    farmerPassword && {
      name: 'Rajendra Patel',
      email: 'rajendra@patelagro.in',
      password: farmerPassword,
      phone: '+91 98260 44120',
      address: 'Village Ashta, Sehore, Madhya Pradesh',
      role: 'farmer',
    },
    farmerPassword && {
      name: 'Sunita Deshmukh',
      email: 'sunita@sahyadrifpo.in',
      password: farmerPassword,
      phone: '+91 98230 55110',
      address: 'Lasalgaon, Nashik, Maharashtra',
      role: 'farmer',
    },
    buyerPassword && {
      name: 'Meera Krishnan',
      email: 'meera@freshbasket.co.in',
      password: buyerPassword,
      phone: '+91 98450 77890',
      address: 'Indiranagar, Bengaluru, Karnataka',
      role: 'buyer',
    },
  ].filter(Boolean);

  const farmers = [];

  for (const account of accounts) {
    let user = await User.findOne({ email: account.email });
    if (!user) {
      user = await User.create(account);
      console.info(`[Seed] Created default ${account.role} account: ${account.email}`);
    }
    if (account.role === 'farmer') {
      farmers.push(user);
    }
  }

  if (farmers.length > 0 && (await Crop.countDocuments()) === 0) {
    const primaryFarmer = farmers[0];
    const secondaryFarmer = farmers[1] || farmers[0];
    const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    await Crop.insertMany([
      {
        farmerId: primaryFarmer._id,
        cropName: 'Sharbati Wheat (MP Gold)',
        category: 'Grains & Cereals',
        description:
          'Sun-dried, golden Sharbati wheat cleaned and graded at farm gate with 10.5% moisture. Ideal for stone-ground atta mills.',
        quantity: 8500,
        unit: 'kg',
        quality: 'Grade A',
        expectedPrice: 31,
        location: 'Sehore, Madhya Pradesh',
        images: ['/images/crop-wheat.svg'],
        biddingEndTime: daysFromNow(7),
        status: 'active',
        createdAt: daysFromNow(-1),
      },
      {
        farmerId: secondaryFarmer._id,
        cropName: 'Nashik Red Onions',
        category: 'Vegetables',
        description:
          'Uniform 55mm+ Nashik red onions cured for extended shelf life and packed in 50 kg breathable mesh bags.',
        quantity: 12000,
        unit: 'kg',
        quality: 'Export Quality',
        expectedPrice: 24,
        location: 'Nashik, Maharashtra',
        images: ['/images/crop-onions.svg'],
        biddingEndTime: daysFromNow(5),
        status: 'active',
        createdAt: daysFromNow(-2),
      },
      {
        farmerId: primaryFarmer._id,
        cropName: '1121 Steam Basmati Paddy',
        category: 'Grains & Cereals',
        description:
          'Extra-long grain 1121 Basmati lot with strong natural aroma and minimal broken percentage.',
        quantity: 6000,
        unit: 'kg',
        quality: 'Export Quality',
        expectedPrice: 76,
        location: 'Karnal, Haryana',
        images: ['/images/crop-rice.svg'],
        biddingEndTime: daysFromNow(9),
        status: 'active',
        createdAt: daysFromNow(-3),
      },
      {
        farmerId: secondaryFarmer._id,
        cropName: 'Ratnagiri Alphonso Mangoes',
        category: 'Fruits',
        description:
          'Carbide-free, residue-tested Ratnagiri Alphonso mangoes harvested at full maturity and packed in ventilated boxes.',
        quantity: 2400,
        unit: 'kg',
        quality: 'Organic Certified',
        expectedPrice: 165,
        location: 'Ratnagiri, Maharashtra',
        images: ['/images/crop-mangoes.svg'],
        biddingEndTime: daysFromNow(4),
        status: 'active',
        createdAt: daysFromNow(-4),
      },
      {
        farmerId: primaryFarmer._id,
        cropName: 'Guntur Teja Red Chilli',
        category: 'Spices',
        description:
          'High-pungency stemless Guntur Teja chillies with vibrant natural ASTA color value for processors and exporters.',
        quantity: 3200,
        unit: 'kg',
        quality: 'Grade A',
        expectedPrice: 210,
        location: 'Guntur, Andhra Pradesh',
        images: ['/images/crop-chilli.svg'],
        biddingEndTime: daysFromNow(6),
        status: 'active',
        createdAt: daysFromNow(-5),
      },
      {
        farmerId: secondaryFarmer._id,
        cropName: 'Erode Organic Turmeric Fingers',
        category: 'Spices',
        description:
          'NPOP-certified Erode turmeric fingers testing 4.2% curcumin content. Zero artificial polishing agents.',
        quantity: 4800,
        unit: 'kg',
        quality: 'Organic Certified',
        expectedPrice: 138,
        location: 'Erode, Tamil Nadu',
        images: ['/images/crop-turmeric.svg'],
        biddingEndTime: daysFromNow(10),
        status: 'in_negotiation',
        createdAt: daysFromNow(-6),
      },
    ]);
    console.info('[Seed] Created sample MongoDB marketplace crop listings.');
  }
};
