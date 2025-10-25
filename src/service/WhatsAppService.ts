import { exec, ChildProcess } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);
const MAX_RETRIES = 2;
const TIMEOUT = 10000;
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface ProcessError {
  message: string;
}

class WhatsAppService {
  private isConnected: boolean = false;
  private messageQueue: Array<{to: string, message: string, retries: number}> = [];
  private isProcessingQueue: boolean = false;

  async initiateLogin(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const loginProcess: ChildProcess = exec("npx mudslide login");

      if (!loginProcess.stdout || !loginProcess.stdin || !loginProcess.stderr) {
        reject(new Error("Failed to create process streams"));
        return;
      }

      loginProcess.stdout.on("data", async (data: string) => {
        console.log(data);

        if (data.includes("success   Logged in")) {
          await delay(2000);
          loginProcess.stdin!.write("\n"); 
          this.isConnected = true;
          await this.sendConnectionNotification();
          resolve(true);
        }
      });

      loginProcess.stderr.on("data", (data: string) => {
        reject(new Error(data));
      });

      loginProcess.on("error", (error: ProcessError) => {
        reject(new Error(`Process error: ${error.message}`));
      });

      const timeout = setTimeout(() => {
        loginProcess.kill();
        reject(new Error("Login process timed out"));
      }, 60000);

      loginProcess.on("exit", () => {
        clearTimeout(timeout);
      });
    });
  }

  async checkConnection(): Promise<{ isConnected: boolean }> {
    try {
      const { stdout } = await execAsync("npx mudslide me");
      this.isConnected = stdout.includes("@s.whatsapp.net");

      if (this.isConnected) {
        await this.sendConnectionNotification();
      }

      return { isConnected: this.isConnected };
    } catch (error) {
      this.isConnected = false;
      return { isConnected: false };
    }
  }

  async sendMessage(to: string, message: string, retryCount: number = 0): Promise<boolean> {
    try {
      const formattedMessage = message
        .replace(/\n/g, '\\n')
        .replace(/"/g, '\\"')
        .replace(/\$/g, '\\$');

      const command = `npx mudslide@latest send ${to} "${formattedMessage}"`;
      
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('WhatsApp timeout')), TIMEOUT)
      );

      const execPromise = execAsync(command);
      
      const { stdout, stderr } = await Promise.race([execPromise, timeoutPromise]);

      if (stderr && !stdout.includes('success')) {
        throw new Error(stderr);
      }

      console.log(`✅ WhatsApp sent (attempt ${retryCount + 1})`);
      return true;
      
    } catch (error) {
      console.error(`⚠️ WhatsApp attempt ${retryCount + 1} failed:`, error);
      
      if (retryCount < MAX_RETRIES) {
        await delay(2000 * (retryCount + 1));
        return this.sendMessage(to, message, retryCount + 1);
      }
      
      this.addToQueue(to, message);
      return false;
    }
  }

  private addToQueue(to: string, message: string) {
    this.messageQueue.push({ to, message, retries: 0 });
    console.log(`📋 Added to queue. Queue size: ${this.messageQueue.length}`);
    
    if (!this.isProcessingQueue) {
      this.processQueue();
    }
  }

  private async processQueue() {
    if (this.messageQueue.length === 0) {
      this.isProcessingQueue = false;
      return;
    }

    this.isProcessingQueue = true;
    const item = this.messageQueue.shift();
    
    if (!item) return;

    console.log(`🔄 Processing queued message. Remaining: ${this.messageQueue.length}`);
    
    await delay(3000);
    const sent = await this.sendMessage(item.to, item.message, item.retries);
    
    if (!sent && item.retries < MAX_RETRIES) {
      item.retries++;
      this.messageQueue.push(item);
    }

    setTimeout(() => this.processQueue(), 1000);
  }

  private async sendConnectionNotification(): Promise<void> {
    try {
      const timestamp = new Date().toLocaleString();
      const message = `🟢 Notificaciones Conectadas\n⏰ ${timestamp}`;
      
      await this.sendMessage("me", message);
    } catch (error) {
      console.error("❌ Connection notification error:", error);
    }
  }

  getQueueSize(): number {
    return this.messageQueue.length;
  }
}

export default new WhatsAppService();