require('dotenv').config();
const TwitterViewerScraper = require('./scraper');
const TelegramSender = require('./telegram');

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID;

const scraper = new TwitterViewerScraper();
const telegram = new TelegramSender(TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID);

async function testSingleAccount() {
    console.log('🧪 Testing with @nexustransfer account...\n');
    
    try {
        // Test scraper
        console.log('📥 Fetching tweets...');
        const tweets = await scraper.fetchTweets('nexustransfer');
        
        if (tweets.length === 0) {
            console.log('❌ No tweets found!');
            return;
        }
        
        console.log(`✅ Found ${tweets.length} tweets\n`);
        
        // İlk tweet'i göster
        const firstTweet = tweets[0];
        console.log('📝 First tweet details:');
        console.log('ID:', firstTweet.id);
        console.log('Original text:', firstTweet.text.substring(0, 100) + '...');
        console.log('Images:', firstTweet.images.length, 'image(s)');
        console.log('First image URL:', firstTweet.images[0]);
        
        // Text temizleme testi
        const cleanedText = scraper.cleanText(firstTweet.text);
        console.log('\n🧹 Cleaned text:', cleanedText.substring(0, 100) + '...');
        
        // Filtreleme testi
        const shouldSkip = scraper.shouldSkipTweet(firstTweet.text);
        console.log('🚫 Should skip?:', shouldSkip);
        
        if (!shouldSkip) {
            // Telegram'a gönderme testi
            console.log('\n📤 Sending to Telegram...');
            const tweetToSend = {
                ...firstTweet,
                text: cleanedText
            };
            
            const success = await telegram.sendToTelegram(tweetToSend);
            if (success) {
                console.log('✅ Successfully sent to Telegram!');
            } else {
                console.log('❌ Failed to send to Telegram');
            }
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Çalıştır
testSingleAccount().then(() => {
    console.log('\n✅ Test completed!');
    process.exit(0);
}).catch(error => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
});