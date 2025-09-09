const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

class TelegramSender {
    constructor(token, channelId) {
        this.bot = new TelegramBot(token, { polling: false });
        this.channelId = channelId;
        this.tempDir = path.join(__dirname, 'temp');
        
        if (!fs.existsSync(this.tempDir)) {
            fs.mkdirSync(this.tempDir);
        }
    }

    async downloadImage(imageUrl) {
        try {
            const fileName = `image_${Date.now()}_${Math.random().toString(36).substring(7)}.jpg`;
            const filePath = path.join(this.tempDir, fileName);
            
            const response = await axios({
                method: 'GET',
                url: imageUrl,
                responseType: 'stream',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            });
            
            const writer = fs.createWriteStream(filePath);
            response.data.pipe(writer);
            
            return new Promise((resolve, reject) => {
                writer.on('finish', () => resolve(filePath));
                writer.on('error', reject);
            });
        } catch (error) {
            console.error('Error downloading image:', error.message);
            return null;
        }
    }

    cleanupTempFile(filePath) {
        try {
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        } catch (error) {
            console.error('Error deleting temp file:', error.message);
        }
    }

    async sendToTelegram(tweet) {
        try {
            const cleanedText = tweet.text;
            const caption = cleanedText;
            
            if (tweet.images.length === 1) {
                const imagePath = await this.downloadImage(tweet.images[0]);
                if (imagePath) {
                    await this.bot.sendPhoto(this.channelId, imagePath, {
                        caption: caption,
                        parse_mode: 'HTML'
                    });
                    this.cleanupTempFile(imagePath);
                }
            } else if (tweet.images.length > 1) {
                const mediaGroup = [];
                const downloadedImages = [];
                
                for (let i = 0; i < Math.min(tweet.images.length, 10); i++) {
                    const imagePath = await this.downloadImage(tweet.images[i]);
                    if (imagePath) {
                        downloadedImages.push(imagePath);
                        mediaGroup.push({
                            type: 'photo',
                            media: imagePath,
                            caption: i === 0 ? caption : undefined,
                            parse_mode: i === 0 ? 'HTML' : undefined
                        });
                    }
                }
                
                if (mediaGroup.length > 0) {
                    await this.bot.sendMediaGroup(this.channelId, mediaGroup);
                    downloadedImages.forEach(path => this.cleanupTempFile(path));
                }
            }
            
            console.log(`✅ Tweet sent to Telegram from @${tweet.username}`);
            return true;
        } catch (error) {
            console.error('Error sending to Telegram:', error.message);
            return false;
        }
    }
}

module.exports = TelegramSender;