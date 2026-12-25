
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { HouseInfo } from '../types';
import { HouseBanner } from './HouseBanner';

interface Props {
  house: HouseInfo | null;
  displayName: string;
  open: boolean;
  onClose: () => void;
}

export const HouseRevealModal: React.FC<Props> = ({ house, displayName, open, onClose }) => {
  if (!house) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="parchment-card relative max-w-md w-full rounded-2xl p-8 text-center"
            initial={{ scale: 0.78, opacity: 0, y: 24 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.88, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 210, damping: 18 }}
          >
            <div className="flex justify-center mb-2 text-gold">
              <Sparkles className="w-6 h-6" />
            </div>
            <p className="font-serif italic text-lg text-burgundy">The Sorting Hat has spoken...</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-dark-brown mt-1">
              Welcome, {displayName}!
            </h2>

            <div className="flex justify-center my-6">
              <HouseBanner slug={house.slug} name={house.name} />
            </div>

            <p className="font-body text-base text-dark-brown/90 mb-6">
              Every question you answer earns glory for{' '}
              <strong className="text-burgundy">{house.name}</strong> in the Great Hall!
            </p>

            <button
              onClick={onClose}
              className="wax-seal-btn px-8 py-3 rounded-full font-display font-bold tracking-wider text-sm sm:text-base"
            >
              Enter the Waiting Hall
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
