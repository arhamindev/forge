export const DEMO_ADDRESSES = [
  {
    id: 'address-home',
    fullName: 'Alex Morgan',
    phone: '+1 415 555 0136',
    country: 'United States',
    city: 'San Francisco',
    postalCode: '94107',
    street: '410 Townsend Street, Unit 12',
    isDefault: true,
  },
  {
    id: 'address-work',
    fullName: 'Alex Morgan',
    phone: '+1 415 555 0136',
    country: 'United States',
    city: 'Oakland',
    postalCode: '94612',
    street: '1200 Broadway, Suite 400',
    isDefault: false,
  },
]

export const DEMO_BUILDS = [
  {
    id: 'build-am5',
    name: 'Quiet AM5 workstation',
    updatedAt: '2026-12-18',
    configuration: {
      cpu: 'cpu-03',
      motherboard: 'motherboard-03',
      cooler: 'cooler-03',
      memory: 'memory-03',
      gpu: 'gpu-03',
      storage: 'storage-02',
      psu: 'psu-03',
      case: 'case-04',
    },
  },
  {
    id: 'build-am4',
    name: 'Everyday gaming build',
    updatedAt: '2026-12-11',
    configuration: {
      cpu: 'cpu-01',
      motherboard: 'motherboard-01',
      cooler: 'cooler-02',
      memory: 'memory-02',
      gpu: 'gpu-01',
      storage: 'storage-01',
      psu: 'psu-02',
      case: 'case-01',
    },
  },
]

export const DEMO_ORDERS = [
  {
    id: 'FG-20418',
    date: '2026-12-19',
    status: 'Processing',
    items: [{ partId: 'gpu-03', quantity: 1 }, { partId: 'storage-02', quantity: 1 }],
    addressId: 'address-home',
    tracking: null,
  },
  {
    id: 'FG-20372',
    date: '2026-12-14',
    status: 'Shipped',
    items: [{ partId: 'cpu-03', quantity: 1 }, { partId: 'memory-03', quantity: 1 }],
    addressId: 'address-work',
    tracking: 'FGX-8104-2201',
  },
  {
    id: 'FG-20296',
    date: '2026-12-06',
    status: 'Delivered',
    items: [{ partId: 'case-01', quantity: 1 }, { partId: 'psu-03', quantity: 1 }],
    addressId: 'address-home',
    tracking: 'FGX-8091-1438',
  },
  {
    id: 'FG-20241',
    date: '2026-11-28',
    status: 'Pending',
    items: [{ partId: 'motherboard-03', quantity: 1 }],
    addressId: 'address-home',
    tracking: null,
  },
  {
    id: 'FG-20183',
    date: '2026-11-20',
    status: 'Cancelled',
    items: [{ partId: 'cpu-01', quantity: 1 }],
    addressId: 'address-work',
    tracking: null,
  },
]

export const ACCOUNT_COUNTRIES = [
  'United States',
  'Canada',
  'United Kingdom',
  'Australia',
  'Germany',
  'France',
  'India',
  'Japan',
]

export const ACCOUNT_CURRENCIES = ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'INR', 'JPY']
