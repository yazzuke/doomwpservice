import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import helmet from 'helmet';
import webhookRoutes from './routes/webhook';
import WhatsAppService from './service/WhatsAppService';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Routes
app.use('/api/notifications', webhookRoutes);

// Health check
app.get('/health', (req, res) => {
  const queueSize = WhatsAppService.getQueueSize();
  res.json({ 
    status: 'ok', 
    service: 'notifications',
    queueSize 
  });
});

const initializeWhatsApp = async () => {
  try {
    console.log("🔍 Checking WhatsApp connection...");
    const { isConnected } = await WhatsAppService.checkConnection();

    if (!isConnected) {
      console.log("⚠️ WhatsApp not connected. Initiating login...");
      await WhatsAppService.initiateLogin();
    } else {
      console.log("✅ WhatsApp already connected!");
    }
  } catch (error) {
    console.error("❌ WhatsApp initialization error:", error);
  }
};

const startServer = async () => {
  try {
    await initializeWhatsApp();
    
    app.listen(PORT, () => {
      console.log(`📱 Notifications Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();