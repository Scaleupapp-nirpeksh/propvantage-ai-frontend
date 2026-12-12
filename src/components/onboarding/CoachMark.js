import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box, Typography, Button, IconButton, Paper, Fade,
  useTheme, alpha, Chip,
} from '@mui/material';
import { Close, ArrowForward, ArrowBack, Check } from '@mui/icons-material';

const TOOLTIP_WIDTH = 320;
const EDGE = 8;

const isOnScreen = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  // Off to the side (a closed drawer). Above or below is fine: it can be scrolled to.
  if (r.right <= 0 || r.left >= window.innerWidth) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none';
};

/**
 * The first element matching the selector that a person can actually see, or
 * null. (The menu is in the page twice, once for phones and once for
 * computers; only one of them is showing.)
 */
export const findVisibleTarget = (selector) => {
  if (!selector || typeof document === 'undefined') return null;
  try {
    return Array.from(document.querySelectorAll(selector)).find(isOnScreen) || null;
  } catch {
    return null; // a selector the browser cannot read
  }
};

const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));

/**
 * CoachMark — spotlight overlay that highlights a target element
 * with an attached tooltip/popover providing guidance.
 *
 * If the target is not on screen it draws nothing and calls `onMissing`, so
 * the tour can move on or end. It never leaves a dark layer with no way out.
 *
 * @param {object}   props
 * @param {string}   props.target      - CSS selector for the element to highlight
 * @param {string}   props.title       - Tooltip title
 * @param {string}   props.description - Tooltip description
 * @param {'top'|'bottom'|'left'|'right'} [props.placement='bottom'] - Tooltip placement
 * @param {number}   props.step        - Current step number (1-based)
 * @param {number}   props.totalSteps  - Total number of steps
 * @param {Function} props.onNext      - Next step callback
 * @param {Function} props.onPrev      - Previous step callback
 * @param {Function} props.onSkip      - Skip all callback
 * @param {Function} props.onComplete  - Final step complete callback
 * @param {Function} [props.onMissing] - Called when the target is not on screen
 * @param {boolean}  props.open        - Whether this coach mark is visible
 */
const CoachMark = ({
  target,
  title,
  description,
  placement = 'bottom',
  step,
  totalSteps,
  onNext,
  onPrev,
  onSkip,
  onComplete,
  onMissing,
  open,
}) => {
  const theme = useTheme();
  const [rect, setRect] = useState(null);
  const tooltipRef = useRef(null);
  const scrolledRef = useRef(false);
  const onMissingRef = useRef(onMissing);
  onMissingRef.current = onMissing;
  const isLast = step === totalSteps;
  const isFirst = step === 1;

  // Measure the target element
  const measureTarget = useCallback(() => {
    if (!target || !open) return;
    const el = findVisibleTarget(target);
    if (!el) {
      setRect(null);
      if (onMissingRef.current) onMissingRef.current();
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({
      width: r.width,
      height: r.height,
      clientTop: r.top,
      clientLeft: r.left,
    });
    // Bring it into view once. (Not on every scroll, or the page could not be scrolled.)
    if (!scrolledRef.current && (r.top < 0 || r.top > window.innerHeight - 80)) {
      scrolledRef.current = true;
      if (el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [target, open]);

  useEffect(() => {
    measureTarget();
    window.addEventListener('resize', measureTarget);
    // Capture: the page scrolls inside the layout, not the window.
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [measureTarget]);

  if (!open || !rect) return null;

  // Where the tooltip goes. It is always kept inside the window, whatever the
  // size of the target, so its buttons can always be reached.
  const padding = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(TOOLTIP_WIDTH, vw - 2 * EDGE);
  const centredLeft = clamp(rect.clientLeft + rect.width / 2 - width / 2, EDGE, vw - width - EDGE);
  const tooltipStyle = { width };

  let side = placement;
  if (side === 'right' && rect.clientLeft + rect.width + padding + width > vw - EDGE) side = 'bottom';
  if (side === 'left' && rect.clientLeft - padding - width < EDGE) side = 'bottom';

  switch (side) {
    case 'top':
      tooltipStyle.bottom = clamp(vh - rect.clientTop + padding, EDGE, vh - 220);
      tooltipStyle.left = centredLeft;
      break;
    case 'right':
      tooltipStyle.top = clamp(rect.clientTop + rect.height / 2 - 90, EDGE, vh - 240);
      tooltipStyle.left = rect.clientLeft + rect.width + padding;
      break;
    case 'left':
      tooltipStyle.top = clamp(rect.clientTop + rect.height / 2 - 90, EDGE, vh - 240);
      tooltipStyle.left = rect.clientLeft - padding - width;
      break;
    case 'bottom':
    default:
      tooltipStyle.top = clamp(rect.clientTop + rect.height + padding, EDGE, vh - 240);
      tooltipStyle.left = centredLeft;
      break;
  }

  return (
    <>
      {/* Backdrop with spotlight cutout */}
      <Box
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: theme.zIndex.modal + 1,
          pointerEvents: 'none',
        }}
      >
        {/* Semi-transparent overlay with hole */}
        <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'all' }}>
          <defs>
            <mask id={`coach-mask-${step}`}>
              <rect width="100%" height="100%" fill="white" />
              <rect
                x={rect.clientLeft - 6}
                y={rect.clientTop - 6}
                width={rect.width + 12}
                height={rect.height + 12}
                rx={8}
                fill="black"
              />
            </mask>
          </defs>
          <rect
            width="100%" height="100%"
            fill="rgba(0,0,0,0.5)"
            mask={`url(#coach-mask-${step})`}
            onClick={onSkip}
          />
        </svg>

        {/* Highlight ring around target */}
        <Box
          sx={{
            position: 'fixed',
            top: rect.clientTop - 6,
            left: rect.clientLeft - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            borderRadius: 2,
            border: '2px solid',
            borderColor: 'primary.main',
            boxShadow: `0 0 0 4px ${alpha(theme.palette.primary.main, 0.2)}`,
            pointerEvents: 'none',
            animation: 'pulse 2s ease-in-out infinite',
            '@keyframes pulse': {
              '0%, 100%': { boxShadow: `0 0 0 4px ${alpha(theme.palette.primary.main, 0.2)}` },
              '50%': { boxShadow: `0 0 0 8px ${alpha(theme.palette.primary.main, 0.1)}` },
            },
          }}
        />
      </Box>

      {/* Tooltip */}
      <Fade in>
        <Paper
          ref={tooltipRef}
          elevation={8}
          sx={{
            position: 'fixed',
            ...tooltipStyle,
            zIndex: theme.zIndex.modal + 2,
            maxHeight: `calc(100vh - ${2 * EDGE}px)`,
            overflowY: 'auto',
            p: 2.5,
            borderRadius: 3,
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          {/* Header */}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
            <Chip
              label={`${step} of ${totalSteps}`}
              size="small"
              color="primary"
              sx={{ height: 22, fontSize: '0.688rem', fontWeight: 600 }}
            />
            <IconButton size="small" onClick={onSkip} aria-label="Close tour" sx={{ mt: -0.5, mr: -0.5 }}>
              <Close sx={{ fontSize: 16 }} />
            </IconButton>
          </Box>

          {/* Content */}
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5, lineHeight: 1.3 }}>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.5 }}>
            {description}
          </Typography>

          {/* Progress dots */}
          <Box sx={{ display: 'flex', gap: 0.5, mb: 2 }}>
            {Array.from({ length: totalSteps }).map((_, i) => (
              <Box
                key={i}
                sx={{
                  width: i + 1 === step ? 20 : 6,
                  height: 6,
                  borderRadius: 3,
                  bgcolor: i + 1 <= step ? 'primary.main' : alpha(theme.palette.primary.main, 0.2),
                  transition: 'all 0.3s',
                }}
              />
            ))}
          </Box>

          {/* Actions */}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button size="small" onClick={onSkip} sx={{ color: 'text.secondary', fontSize: '0.75rem' }}>
              Skip tour
            </Button>
            <Box sx={{ display: 'flex', gap: 1 }}>
              {!isFirst && (
                <Button size="small" startIcon={<ArrowBack sx={{ fontSize: 14 }} />} onClick={onPrev}>
                  Back
                </Button>
              )}
              <Button
                size="small"
                variant="contained"
                endIcon={isLast ? <Check sx={{ fontSize: 14 }} /> : <ArrowForward sx={{ fontSize: 14 }} />}
                onClick={isLast ? onComplete : onNext}
                sx={{ borderRadius: 2 }}
              >
                {isLast ? 'Done' : 'Next'}
              </Button>
            </Box>
          </Box>
        </Paper>
      </Fade>
    </>
  );
};

export default CoachMark;
