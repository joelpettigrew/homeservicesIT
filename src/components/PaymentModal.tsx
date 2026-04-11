import React, { useState, useEffect } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  CardElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import { X, CreditCard, Loader2, CheckCircle2, AlertCircle, Lock } from 'lucide-react';
import { cn } from '../lib/utils';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  amount: number;
  invoiceNumber: number;
  stripePublicKey: string;
  stripeSecretKey: string; // We'll pass this to our backend
}

const CheckoutForm: React.FC<{
  amount: number;
  invoiceNumber: number;
  onSuccess: () => void;
  stripeSecretKey: string;
}> = ({ amount, invoiceNumber, onSuccess, stripeSecretKey }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!stripe || !elements) return;

    setProcessing(true);
    setError(null);

    try {
      // 1. Create PaymentIntent on the server
      const response = await fetch('/api/create-payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          currency: 'usd',
          stripeSecretKey,
          metadata: { invoiceNumber: invoiceNumber.toString() },
        }),
      });

      const { clientSecret, error: serverError } = await response.json();

      if (serverError) {
        throw new Error(serverError);
      }

      // 2. Confirm the payment on the client
      const result = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: elements.getElement(CardElement) as any,
        },
      });

      if (result.error) {
        setError(result.error.message || 'Payment failed');
      } else if (result.paymentIntent.status === 'succeeded') {
        setSucceeded(true);
        setTimeout(() => {
          onSuccess();
        }, 2000);
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setProcessing(false);
    }
  };

  if (succeeded) {
    return (
      <div className="flex flex-col items-center justify-center py-12 space-y-4 animate-in zoom-in duration-300">
        <div className="w-20 h-20 bg-brand-navy/10 rounded-full flex items-center justify-center">
          <CheckCircle2 className="w-10 h-10 text-brand-navy" />
        </div>
        <div className="text-center">
          <h3 className="text-xl font-bold text-slate-900">Payment Successful!</h3>
          <p className="text-sm text-slate-500">Invoice #{invoiceNumber} has been paid.</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
          <div className="flex justify-between items-center mb-4">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Amount to Pay</span>
            <span className="text-xl font-black text-slate-900">${amount.toFixed(2)}</span>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
              <CreditCard className="w-3 h-3" />
              Card Details
            </label>
            <div className="p-3 bg-white border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-brand-navy/20 focus-within:border-brand-navy transition-all">
              <CardElement
                options={{
                  style: {
                    base: {
                      fontSize: '16px',
                      color: '#0F0E47',
                      '::placeholder': {
                        color: '#94a3b8',
                      },
                    },
                    invalid: {
                      color: '#dc2626',
                    },
                  },
                }}
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2 animate-in slide-in-from-top-2 duration-300">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-red-700 font-medium">{error}</p>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={!stripe || processing}
        className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-sm hover:bg-brand-deep transition-all shadow-lg shadow-brand-navy/20 disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
      >
        {processing ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Processing...
          </>
        ) : (
          <>
            <Lock className="w-4 h-4" />
            Pay ${amount.toFixed(2)}
          </>
        )}
      </button>

      <p className="text-[10px] text-center text-slate-400 uppercase tracking-widest font-bold">
        Secure payment powered by Stripe
      </p>
    </form>
  );
};

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  amount,
  invoiceNumber,
  stripePublicKey,
  stripeSecretKey,
}) => {
  if (!isOpen) return null;

  const publicKey = stripePublicKey || (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string);
  const stripePromise = publicKey ? loadStripe(publicKey) : Promise.resolve(null);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in slide-in-from-bottom-4 duration-300">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-brand-navy/10 rounded-xl">
              <CreditCard className="w-5 h-5 text-brand-navy" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Process Payment</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Invoice #{invoiceNumber}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-400 hover:text-slate-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-8">
          <Elements stripe={stripePromise}>
            <CheckoutForm
              amount={amount}
              invoiceNumber={invoiceNumber}
              onSuccess={onSuccess}
              stripeSecretKey={stripeSecretKey}
            />
          </Elements>
        </div>
      </div>
    </div>
  );
};
