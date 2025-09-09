require('dotenv').config();
const cron = require('node-cron');
const TwitterViewerScraper = require('./scraper');
const TelegramSender = require('./telegram');

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID;

const accounts = [
    'yeniacikcom',
    'Diamond_Tranfer',
    'yenisafakspor',
    'nexustransfer',
    'futbolarena',
    'tribundergi',
    'penaltisport',
    'TransferMerkez',
    'SutSpor',
    'trtspor',
    'DeportesReports'
];

const scraper = new TwitterViewerScraper();
const telegram = new TelegramSender(TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID);

async function checkAccount(username) {
    try {
        console.log(`🔍 Checking @${username}...`);
        
        const tweets = await scraper.fetchTweets(username);
        
        if (tweets.length === 0) {
            console.log(`⚠️ No tweets found for @${username}`);
            return;
        }
        
        // Sadece ilk (en son) tweet'i kontrol et
        const latestTweet = tweets[0];
        
        if (scraper.shouldSkipTweet(latestTweet.text)) {
            console.log(`⏭️ Skipping sponsored/collaboration tweet from @${username}`);
            return;
        }
        
        if (scraper.isNewTweet(username, latestTweet.id)) {
            const cleanedText = scraper.cleanText(latestTweet.text);
            
            // RT'leri ve boş metinleri atla
            if (cleanedText && cleanedText.length > 10) {
                const tweetToSend = {
                    ...latestTweet,
                    text: cleanedText
                };
                
                await telegram.sendToTelegram(tweetToSend);
                scraper.updateLastTweet(username, latestTweet.id);
                console.log(`📨 New tweet from @${username} sent to Telegram`);
                
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
        } else {
            console.log(`⏸️ No new tweets from @${username}`);
        }
        
    } catch (error) {
        console.error(`❌ Error checking @${username}:`, error.message);
    }
}

async function checkAllAccounts() {
    console.log(`\n📅 ${new Date().toLocaleString()} - Starting check cycle...`);
    
    for (const account of accounts) {
        await checkAccount(account);
        await new Promise(resolve => setTimeout(resolve, 3000 + Math.random() * 2000));
    }
    
    console.log('✅ Check cycle completed\n');
}

async function start() {
    console.log('🚀 Twitter Viewer Monitor Bot Started');
    console.log(`📱 Telegram Channel: ${TELEGRAM_CHANNEL_ID}`);
    console.log(`👥 Monitoring ${accounts.length} accounts`);
    console.log('⏰ Check interval: 5 minutes\n');
    
    await checkAllAccounts();
    
    cron.schedule('*/5 * * * *', async () => {
        await checkAllAccounts();
    });
    
    console.log('🔄 Scheduler started - checking every 5 minutes');
}

process.on('SIGINT', () => {
    console.log('\n👋 Bot stopped');
    process.exit(0);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (error) => {
    console.error('Unhandled Rejection:', error);
});

start().catch(console.error);