import { useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import { collection, query, where, getDocs, doc, onSnapshot } from 'firebase/firestore';

export interface UsageLimits {
  customerCount: number;
  addressCount: number;
  photoCount: number;
  isOverCustomerLimit: boolean;
  isOverAddressLimit: boolean;
  isOverPhotoLimit: boolean;
}

const LIMITS = {
  CUSTOMERS: 50,
  ADDRESSES: 200,
  PHOTOS_PER_MONTH: 1000,
};

export const useUsageLimits = () => {
  const [usage, setUsage] = useState<UsageLimits>({
    customerCount: 0,
    addressCount: 0,
    photoCount: 0,
    isOverCustomerLimit: false,
    isOverAddressLimit: false,
    isOverPhotoLimit: false,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const fetchUsage = async () => {
      const customerQuery = query(collection(db, 'customers'), where('ownerId', '==', user.uid));
      const customerSnap = await getDocs(customerQuery);
      const customers = customerSnap.docs.map(d => d.data());
      const customerCount = customers.length;
      const addressCount = customers.reduce((acc, curr) => acc + (curr.addresses?.length || 0), 0);

      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      
      const userDoc = await getDocs(query(collection(db, 'users'), where('email', '==', user.email)));
      const userData = userDoc.docs[0]?.data();
      const photoCount = userData?.usage?.photoCount || 0;

      setUsage({
        customerCount,
        addressCount,
        photoCount,
        isOverCustomerLimit: customerCount >= LIMITS.CUSTOMERS,
        isOverAddressLimit: addressCount >= LIMITS.ADDRESSES,
        isOverPhotoLimit: photoCount >= LIMITS.PHOTOS_PER_MONTH,
      });
      setLoading(false);
    };

    fetchUsage();
  }, []);

  return { usage, loading, LIMITS };
};
