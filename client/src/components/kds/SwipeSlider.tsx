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
  height = 38,
  className = ''
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const knobWidth = height; // Square knob matching height

  // Update container width on mount and resize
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

  const maxDrag = Math.max(0, containerWidth - knobWidth - 4); // 2px margin on sides
  const progress = maxDrag > 0 ? Math.min(1, Math.max(0, dragX / maxDrag)) : 0;
  const isPastThreshold = progress >= 0.70;

  const triggerSuccess = useCallback(() => {
    setIsSuccess(true);
    setDragX(maxDrag);
    try {
      onSwipeSuccess();
    } catch (e) {
      console.error('[SwipeSlider] Error on success callback:', e);
    }
    // Auto reset after 1.2s if still mounted
    setTimeout(() => {
      setIsSuccess(false);
      setDragX(0);
      setIsDragging(false);
    }, 1200);
  }, [maxDrag, onSwipeSuccess]);

  // Touch handlers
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

  // Mouse drag handlers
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

  // Styling themes
  const colorStyles = {
    blue: {
      bg: 'bg-blue-950/20 border-blue-500/30 text-blue-900',
      fill: 'bg-gradient-to-r from-blue-600 to-blue-500',
      knob: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/30',
      text: 'text-blue-700'
    },
    emerald: {
      bg: 'bg-emerald-950/20 border-emerald-500/30 text-emerald-900',
      fill: 'bg-gradient-to-r from-emerald-600 to-emerald-500',
      knob: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/30',
      text: 'text-emerald-700'
    },
    purple: {
      bg: 'bg-purple-950/20 border-purple-500/30 text-purple-900',
      fill: 'bg-gradient-to-r from-purple-700 to-purple-600',
      knob: 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-500/30',
      text: 'text-purple-700'
    },
    amber: {
      bg: 'bg-amber-950/20 border-amber-500/30 text-amber-900',
      fill: 'bg-gradient-to-r from-amber-600 to-amber-500',
      knob: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-500/30',
      text: 'text-amber-700'
    }
  }[variant];

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px` }}
      className={`relative w-full rounded-xl border overflow-hidden select-none touch-none ${colorStyles.bg} ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-grab'
      } ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Sliding Fill Progress */}
      <div
        className={`absolute top-0 bottom-0 left-0 transition-all duration-75 ${colorStyles.fill}`}
        style={{
          width: isSuccess ? '100%' : `${dragX + knobWidth}px`,
          opacity: 0.18 + progress * 0.45
        }}
      />

      {/* Center Label Text */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4">
        <span
          className={`text-[11px] font-black uppercase tracking-wider transition-opacity duration-150 ${colorStyles.text}`}
          style={{
            opacity: Math.max(0.2, 1 - progress * 1.4)
          }}
        >
          {isSuccess ? 'Completed ✓' : isPastThreshold ? 'Release to Confirm' : label}
        </span>
      </div>

      {/* Draggable Knob */}
      <div
        onMouseDown={handleMouseDown}
        style={{
          width: `${knobWidth - 4}px`,
          height: `${height - 4}px`,
          transform: `translateX(${dragX}px)`,
          transition: isDragging ? 'none' : 'transform 0.22s cubic-bezier(0.18, 0.89, 0.32, 1.28)'
        }}
        className={`absolute top-[2px] left-[2px] rounded-lg flex items-center justify-center shadow-md cursor-grab active:cursor-grabbing z-10 transition-colors ${
          colorStyles.knob
        }`}
      >
        {disabled ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : isSuccess ? (
          <Check className="w-4 h-4 stroke-[3]" />
        ) : (
          <ChevronsRight
            className={`w-4 h-4 stroke-[2.5] transition-transform ${
              isPastThreshold ? 'scale-125' : ''
            }`}
          />
        )}
      </div>
    </div>
  );
};
