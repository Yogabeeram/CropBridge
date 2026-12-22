import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
let csrfToken = '';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    if (
      csrfToken &&
      config.method &&
      !['get', 'head', 'options'].includes(config.method.toLowerCase())
    ) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const fetchCsrfToken = async () => {
  const response = await apiClient.get('/auth/csrf');
  csrfToken = response.data.data.csrfToken;
  return response.data;
};

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalizedError = {
      status: error.response?.status || 0,
      message:
        error.response?.data?.message ||
        error.message ||
        'An unexpected network error occurred.',
      details: error.response?.data?.details || null,
    };
    return Promise.reject(normalizedError);
  }
);

export const fetchHealthStatus = async () => {
  const response = await apiClient.get('/health');
  return response.data;
};

export const registerUser = async (payload) => {
  const response = await apiClient.post('/auth/register', payload);
  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await apiClient.post('/auth/login', credentials);
  return response.data;
};

export const logoutUser = async () => {
  const response = await apiClient.post('/auth/logout');
  return response.data;
};

export const getCurrentUser = async () => {
  const response = await apiClient.get('/auth/me');
  return response.data;
};

export const fetchFarmerDashboard = async () => {
  const response = await apiClient.get('/farmer/dashboard');
  return response.data;
};

export const fetchBuyerDashboard = async () => {
  const response = await apiClient.get('/buyer/dashboard');
  return response.data;
};

export const fetchAdminDashboard = async () => {
  const response = await apiClient.get('/admin/dashboard');
  return response.data;
};

export const fetchAdminUsers = async (filters = {}) => {
  const response = await apiClient.get('/admin/users', { params: filters });
  return response.data;
};

export const fetchAdminUserById = async (userId) => {
  const response = await apiClient.get(`/admin/users/${userId}`);
  return response.data;
};

export const fetchFarmerVerifications = async (filters = {}) => {
  const response = await apiClient.get('/admin/farmers/verifications', {
    params: filters,
  });
  return response.data;
};

export const reviewFarmerVerification = async (farmerId, status, reason = '') => {
  const response = await apiClient.patch(
    `/admin/farmers/${farmerId}/verification`,
    { status, reason }
  );
  return response.data;
};

export const updateAdminUserStatus = async (userId, accountStatus) => {
  const response = await apiClient.patch(`/admin/users/${userId}/status`, {
    accountStatus,
  });
  return response.data;
};

export const updateAdminUserRole = async (userId, role) => {
  const response = await apiClient.patch(`/admin/users/${userId}/role`, { role });
  return response.data;
};

export const fetchAdminRecords = async (type, filters = {}) => {
  const response = await apiClient.get(`/admin/records/${type}`, {
    params: filters,
  });
  return response.data;
};

export const fetchMyCrops = async () => {
  const response = await apiClient.get('/crops/my');
  return response.data;
};

export const fetchMarketplaceCrops = async (filters = {}) => {
  const params = {};
  if (filters.search?.trim()) params.search = filters.search.trim();
  if (filters.category && filters.category !== 'All') params.category = filters.category;
  if (filters.location?.trim()) params.location = filters.location.trim();
  if (filters.minPrice !== undefined && filters.minPrice !== '') params.minPrice = filters.minPrice;
  if (filters.maxPrice !== undefined && filters.maxPrice !== '') params.maxPrice = filters.maxPrice;
  if (filters.sort) params.sort = filters.sort;

  const response = await apiClient.get('/crops', { params });
  return response.data;
};

export const fetchCropById = async (cropId) => {
  const response = await apiClient.get(`/crops/${cropId}`);
  return response.data;
};

export const placeBid = async (payload) => {
  const response = await apiClient.post('/bids', payload);
  return response.data;
};

export const fetchMyBids = async () => {
  const response = await apiClient.get('/bids/my');
  return response.data;
};

export const fetchFarmerIncomingBids = async () => {
  const response = await apiClient.get('/bids/farmer');
  return response.data;
};

export const respondToFarmerBid = async (bidId, status) => {
  const response = await apiClient.patch(`/bids/${bidId}/status`, { status });
  return response.data;
};

export const fetchMyOrders = async () => {
  const response = await apiClient.get('/orders/my');
  return response.data;
};

export const fetchOrderById = async (orderId) => {
  const response = await apiClient.get(`/orders/${orderId}`);
  return response.data;
};

export const updateOrderStatus = async (orderId, status) => {
  const response = await apiClient.patch(`/orders/${orderId}/status`, { status });
  return response.data;
};

export const createOrderPayment = async (orderId, paymentMethod) => {
  const response = await apiClient.post(`/payments/orders/${orderId}/create`, {
    paymentMethod,
  });
  return response.data;
};

export const simulatePayment = async (paymentId, outcome) => {
  const response = await apiClient.post(`/payments/${paymentId}/simulate`, {
    outcome,
  });
  return response.data;
};

export const fetchOrderPayments = async (orderId) => {
  const response = await apiClient.get(`/payments/orders/${orderId}`);
  return response.data;
};

export const assignOrderTransport = async (orderId, payload) => {
  const response = await apiClient.post(`/transports/orders/${orderId}`, payload);
  return response.data;
};

export const fetchOrderTransport = async (orderId) => {
  const response = await apiClient.get(`/transports/orders/${orderId}`);
  return response.data;
};

export const updateTransportStatus = async (transportId, payload) => {
  const response = await apiClient.patch(
    `/transports/${transportId}/status`,
    payload
  );
  return response.data;
};

export const fetchNotifications = async ({ page = 1, limit = 20 } = {}) => {
  const response = await apiClient.get('/notifications', {
    params: { page, limit },
  });
  return response.data;
};

export const markNotificationRead = async (notificationId) => {
  const response = await apiClient.patch(`/notifications/${notificationId}/read`);
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await apiClient.patch('/notifications/read-all');
  return response.data;
};

export const deleteNotification = async (notificationId) => {
  const response = await apiClient.delete(`/notifications/${notificationId}`);
  return response.data;
};

export const createCropListing = async (payload) => {
  const response = await apiClient.post('/crops', payload);
  return response.data;
};

export const updateCropListing = async (cropId, payload) => {
  const response = await apiClient.put(`/crops/${cropId}`, payload);
  return response.data;
};

export const deleteCropListing = async (cropId) => {
  const response = await apiClient.delete(`/crops/${cropId}`);
  return response.data;
};

export const uploadCropImages = async (files) => {
  const formData = new FormData();
  Array.from(files).forEach((file) => {
    formData.append('images', file);
  });

  const response = await apiClient.post('/crops/upload-images', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};
