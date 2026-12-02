import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middlewares/errorHandler.js';
import { requireClienteMesaAuth } from '../../middlewares/auth.js';
import { chatbotLimiter } from '../../middlewares/rateLimiter.js';
import { generarRecomendacionChatbot } from './chatbot.service.js';

const router = Router();

const chatSchema = z.object({
  mensaje: z.string().min(2, 'Escribe qué te provoca comer o tus preferencias.').max(400),
  historial: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1500),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

// POST /api/chatbot/recomendar
router.post(
  '/recomendar',
  requireClienteMesaAuth,
  chatbotLimiter,
  asyncHandler(async (req, res) => {
    const { mensaje, historial } = chatSchema.parse(req.body);
    const respuesta = await generarRecomendacionChatbot({
      sesionMesaId: req.mesaSession.sesion_mesa_id,
      mensaje,
      historial,
    });
    res.json({ ok: true, ...respuesta });
  })
);

export default router;
