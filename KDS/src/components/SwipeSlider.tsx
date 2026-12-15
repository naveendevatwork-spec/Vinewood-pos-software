import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronsRight, Check, Loader2 } from 'lucide-react';

interface SwipeSliderProps {
  label: string;
  onSwipeSuccess: () => void | Promise<void>;
  disabled?: boolean;
  variant?: 'blue' | 'emerald' | 'purple' | 'amber';
  height?: number;
  className?: string;
}

export const SwipeSlider: React.FC<SwipeSliderProps> = ({
  label,
  onSwipeSuccess,
  disabled = false,
  variant = 'blue',
  height = 36,
  className = ''
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const knobWidth = height; // Matching knob height

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const maxDrag = Math.max(0, containerWidth - knobWidth - 4);
  const progress = maxDrag > 0 ? Math.min(1, Math.max(0, dragX / maxDrag)) : 0;
  const isPastThreshold = progress >= 0.70;

  const triggerSuccess = useCallback(() => {
    setIsSuccess(true);
    setDragX(maxDrag);
    try {
      onSwipeSuccess();
    } catch (e) {
      console.error('[SwipeSlider KDS] Success callback error:', e);
    }
    setTimeout(() => {
      setIsSuccess(false);
      setDragX(0);
      setIsDragging(false);
    }, 1200);
  }, [maxDrag, onSwipeSuccess]);

  // Touch event handlers
  const touchStartXRef = useRef<number>(0);
  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled || isSuccess) return;
    touchStartXRef.current = e.touches[0].clientX - dragX;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || disabled || isSuccess) return;
    const currentX = e.touches[0].clientX;
    const newX = Math.min(maxDrag, Math.max(0, currentX - touchStartXRef.current));
    setDragX(newX);
  };

  const handleTouchEnd = () => {
    if (!isDragging || disabled || isSuccess) return;
    setIsDragging(false);
    if (isPastThreshold) {
      triggerSuccess();
    } else {
      setDragX(0);
    }
  };

  // Mouse event handlers
  const mouseStartXRef = useRef<number>(0);
  const handleMouseDown = (e: React.MouseEvent) => {
    if (disabled || isSuccess) return;
    mouseStartXRef.current = e.clientX - dragX;
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || disabled || isSuccess) return;
      const newX = Math.min(maxDrag, Math.max(0, e.clientX - mouseStartXRef.current));
      setDragX(newX);
    };

    const handleMouseUp = () => {
      if (!isDragging || disabled || isSuccess) return;
      setIsDragging(false);
      if (dragX >= maxDrag * 0.70) {
        triggerSuccess();
      } else {
        setDragX(0);
      }
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragX, maxDrag, disabled, isSuccess, triggerSuccess]);

  // Dark Chef ADS styling
  const colorStyles = {
    blue: {
      bg: 'bg-blue-950/40 border-blue-500/40',
      fill: 'bg-gradient-to-r from-blue-600 to-blue-500',
      knob: 'bg-blue-600 active:bg-blue-500 text-white shadow-lg shadow-blue-900/50',
      text: 'text-blue-300'
    },
    emerald: {
      bg: 'bg-emerald-950/40 border-emerald-500/40',
      fill: 'bg-gradient-to-r from-emerald-600 to-emerald-500',
      knob: 'bg-emerald-600 active:bg-emerald-500 text-white shadow-lg shadow-emerald-900/50',
      text: 'text-emerald-300'
    },
    purple: {
      bg: 'bg-purple-950/40 border-purple-500/40',
      fill: 'bg-gradient-to-r from-purple-600 to-purple-500',
      knob: 'bg-purple-600 active:bg-purple-500 text-white shadow-lg shadow-purple-900/50',
      text: 'text-purple-300'
    },
    amber: {
      bg: 'bg-amber-950/40 border-amber-500/40',
      fill: 'bg-gradient-to-r from-amber-600 to-amber-500',
      knob: 'bg-amber-600 active:bg-amber-500 text-white shadow-lg shadow-amber-900/50',
      text: 'text-amber-300'
    }
  }[variant];

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px` }}
      className={`relative w-full rounded-xl border overflow-hidden select-none touch-none ${colorStyles.bg} ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-grab'
      } ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Sliding Fill */}
      <div
        className={`absolute top-0 bottom-0 left-0 transition-all duration-75 ${colorStyles.fill}`}
        style={{
          width: isSuccess ? '100%' : `${dragX + knobWidth}px`,
          opacity: 0.25 + progress * 0.55
        }}
      />

      {/* Label Text */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-3">
        <span
          className={`text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider transition-opacity duration-150 ${colorStyles.text}`}
          style={{
            opacity: Math.max(0.15, 1 - progress * 1.5)
          }}
        >
          {isSuccess ? 'Completed ✓' : isPastThreshold ? 'Release to Confirm' : label}
        </span>
      </div>

      {/* Knob */}
      <div
        onMouseDown={handleMouseDown}
        style={{
          width: `${knobWidth - 4}px`,
          height: `${height - 4}px`,
          transform: `translateX(${dragX}px)`,
          transition: isDragging ? 'none' : 'transform 0.22s cubic-bezier(0.18, 0.89, 0.32, 1.28)'
        }}
        className={`absolute top-[2px] left-[2px] rounded-lg flex items-center justify-center cursor-grab active:cursor-grabbing z-10 ${
          colorStyles.knob
        }`}
      >
        {disabled ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : isSuccess ? (
          <Check className="w-4 h-4 stroke-[3]" />
        ) : (
          <ChevronsRight
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5] transition-transform ${
              isPastThreshold ? 'scale-125' : ''
            }`}
          />
        )}
      </div>
    </div>
  );
};
