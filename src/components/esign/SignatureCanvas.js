// File: src/components/esign/SignatureCanvas.js
// Draw a signature with a finger, pen or mouse. Optional: the typed name and
// the code are the signature; a drawing is added to the signed copy when given.
// Calls onChange with a PNG data URL after each stroke, or null when cleared.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';

const INK = '#0F172A';
const HEIGHT = 180;

const SignatureCanvas = ({ onChange, disabled = false }) => {
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const [hasInk, setHasInk] = useState(false);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  // Size the canvas to its box, sharp on high-density screens (at most 2x keeps the PNG small).
  const fit = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 600;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(HEIGHT * ratio);
    ctxRef.current = null; // the context is set up again on the next stroke
  }, []);

  // The drawing context is only made when someone starts to draw.
  const context = () => {
    if (ctxRef.current) return ctxRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return null;
    const ratio = canvas.width / (canvas.clientWidth || canvas.width);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctxRef.current = ctx;
    return ctx;
  };

  const pointFrom = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const touch = event.touches?.[0] || event.changedTouches?.[0];
    const x = (touch ? touch.clientX : event.clientX) - rect.left;
    const y = (touch ? touch.clientY : event.clientY) - rect.top;
    return { x, y };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    fit();

    const start = (event) => {
      if (disabled) return;
      if (event.cancelable && event.type.startsWith('touch')) event.preventDefault();
      const ctx = context();
      if (!ctx) return;
      drawing.current = true;
      last.current = pointFrom(event);
      ctx.beginPath();
      ctx.arc(last.current.x, last.current.y, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
    };
    const move = (event) => {
      if (!drawing.current) return;
      if (event.cancelable && event.type.startsWith('touch')) event.preventDefault();
      const ctx = context();
      if (!ctx) return;
      const p = pointFrom(event);
      ctx.beginPath();
      ctx.moveTo(last.current.x, last.current.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last.current = p;
    };
    const end = () => {
      if (!drawing.current) return;
      drawing.current = false;
      setHasInk(true);
      try {
        changeRef.current?.(canvas.toDataURL('image/png'));
      } catch {
        changeRef.current?.(null);
      }
    };

    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
    return () => {
      canvas.removeEventListener('mousedown', start);
      canvas.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', end);
      canvas.removeEventListener('touchstart', start);
      canvas.removeEventListener('touchmove', move);
      canvas.removeEventListener('touchend', end);
      canvas.removeEventListener('touchcancel', end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, fit]);

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setHasInk(false);
    changeRef.current?.(null);
  };

  return (
    <Stack spacing={1}>
      <Box
        sx={{
          position: 'relative',
          borderRadius: '12px',
          border: '1.5px dashed',
          borderColor: hasInk ? 'primary.main' : 'divider',
          bgcolor: '#FFFFFF',
          overflow: 'hidden',
        }}
      >
        <Box
          component="canvas"
          ref={canvasRef}
          aria-label="Draw your signature here"
          sx={{ display: 'block', width: '100%', height: HEIGHT, touchAction: 'none', cursor: disabled ? 'not-allowed' : 'crosshair' }}
        />
        {!hasInk && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}
          >
            Sign here with your finger or mouse
          </Typography>
        )}
        <Box sx={{ position: 'absolute', left: 24, right: 24, bottom: 36, borderBottom: '1px solid', borderColor: 'divider', pointerEvents: 'none' }} />
      </Box>
      <Box>
        <Button onClick={clear} disabled={!hasInk || disabled} sx={{ textTransform: 'none', minHeight: 44 }}>
          Clear
        </Button>
      </Box>
    </Stack>
  );
};

export default SignatureCanvas;
