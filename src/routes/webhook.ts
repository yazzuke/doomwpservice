import express from 'express';
import WhatsAppService from '../service/WhatsAppService';

const router = express.Router();

interface NotificationPayload {
  to: string;
  message: string;
  priority?: 'high' | 'low';
}

// Endpoint para recibir notificaciones del servidor principal
router.post('/send', async (req, res) => {
  try {
    const { to, message, priority = 'low' } = req.body as NotificationPayload;

    if (!to || !message) {
      res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: to, message' 
      });
      return;
    }

    // Enviar de forma asíncrona
    WhatsAppService.sendMessage(to, message)
      .then((success) => {
        console.log(success ? '✅ Message sent' : '⚠️ Message queued');
      })
      .catch((error) => {
        console.error('❌ Message error:', error);
      });

    // Responder inmediatamente
    res.status(202).json({ 
      success: true, 
      message: 'Notification accepted and queued',
      queueSize: WhatsAppService.getQueueSize()
    });
  } catch (error) {
    console.error('Error processing notification:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
});

// Endpoint para verificar el estado de la cola
router.get('/queue', (req, res) => {
  res.json({
    queueSize: WhatsAppService.getQueueSize()
  });
});

export default router;