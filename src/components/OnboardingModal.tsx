import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Settings, Users, Calendar, CheckCircle2, Send, 
  ChevronRight, ChevronLeft, X, Sparkles, Building2
} from 'lucide-react';
import { HomeServicesITLogo } from './Logo';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const steps = [
  {
    title: "Welcome to HomeServicesIT!",
    description: "Let's get your business set up for success. This quick tour will show you the basic workflow to manage your service business.",
    icon: Sparkles,
    color: "text-brand-navy",
    bg: "bg-brand-navy/10"
  },
  {
    title: "Business Profile",
    description: "Start by adding your business name, address, and logo in the Business settings. This information will appear on your invoices.",
    icon: Building2,
    color: "text-blue-600",
    bg: "bg-blue-50"
  },
  {
    title: "Add Customers",
    description: "Create your customer database. Add their service addresses, contact info, and recurring service details.",
    icon: Users,
    color: "text-purple-600",
    bg: "bg-purple-50"
  },
  {
    title: "Schedule Work",
    description: "Plan your days by scheduling jobs. You can assign them to yourself or your crew members and optimize your routes.",
    icon: Calendar,
    color: "text-orange-600",
    bg: "bg-orange-50"
  },
  {
    title: "Complete & Invoice",
    description: "Once the work is done, mark it as complete. The system will automatically generate an invoice that you can send to your customer.",
    icon: CheckCircle2,
    color: "text-brand-navy",
    bg: "bg-brand-navy/10"
  }
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onClose }) => {
  const [currentStep, setCurrentStep] = useState(0);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onClose();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  if (!isOpen) return null;

  const step = steps[currentStep];
  const Icon = step.icon;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />
        
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="relative w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl overflow-hidden"
        >
          {/* Progress Bar */}
          <div className="absolute top-0 left-0 right-0 h-1.5 flex">
            {steps.map((_, idx) => (
              <div 
                key={idx}
                className={`flex-1 transition-all duration-500 ${
                  idx <= currentStep ? 'bg-brand-navy' : 'bg-slate-100'
                }`}
              />
            ))}
          </div>

          <button 
            onClick={onClose}
            className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 transition-colors z-10"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="p-8 pt-12 space-y-8">
            <div className="flex flex-col items-center text-center space-y-6">
              <div className={`w-20 h-20 ${step.bg} rounded-[2rem] flex items-center justify-center shadow-inner`}>
                <Icon className={`w-10 h-10 ${step.color}`} />
              </div>
              
              <div className="space-y-3">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  {step.title}
                </h2>
                <p className="text-slate-500 font-medium leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <button
                onClick={handleBack}
                className={`flex items-center gap-2 px-4 py-2 font-bold text-sm transition-all ${
                  currentStep === 0 ? 'opacity-0 pointer-events-none' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>

              <button
                onClick={handleNext}
                className="bg-brand-navy text-white px-8 py-4 rounded-2xl font-black text-sm shadow-xl shadow-brand-navy/20 hover:bg-brand-deep transition-all active:scale-95 flex items-center gap-2"
              >
                {currentStep === steps.length - 1 ? 'Get Started' : 'Next Step'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {currentStep === 0 && (
            <div className="bg-slate-50 p-6 flex items-center justify-center gap-3 border-t border-slate-100">
              <HomeServicesITLogo size="sm" />
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Professional Home Services Management
              </span>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
