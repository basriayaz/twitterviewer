const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');

class TwitterViewerScraper {
    constructor() {
        this.lastTweetsFile = path.join(__dirname, 'last-tweets.json');
        this.lastTweets = this.loadLastTweets();
        this.userAgents = [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        ];
    }

    loadLastTweets() {
        try {
            if (fs.existsSync(this.lastTweetsFile)) {
                const data = fs.readFileSync(this.lastTweetsFile, 'utf8');
                return new Map(JSON.parse(data));
            }
        } catch (error) {
            console.log('📁 Creating new tweet tracking file...');
        }
        return new Map();
    }

    saveLastTweets() {
        try {
            const data = JSON.stringify(Array.from(this.lastTweets.entries()));
            fs.writeFileSync(this.lastTweetsFile, data, 'utf8');
        } catch (error) {
            console.error('Error saving last tweets:', error.message);
        }
    }

    getRandomUserAgent() {
        return this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
    }

    async delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async fetchTweets(username) {
        try {
            const url = `https://twitterviewer.com/${username}`;
            
            await this.delay(Math.random() * 2000 + 1000);
            
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': this.getRandomUserAgent(),
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9',
                    'Accept-Encoding': 'gzip, deflate, br',
                    'Connection': 'keep-alive',
                    'Upgrade-Insecure-Requests': '1',
                    'Sec-Fetch-Dest': 'document',
                    'Sec-Fetch-Mode': 'navigate',
                    'Sec-Fetch-Site': 'none',
                    'Cache-Control': 'no-cache'
                },
                timeout: 15000,
                maxRedirects: 5
            });

            const $ = cheerio.load(response.data);
            const tweets = [];

            // TwitterViewer'ın yeni HTML yapısına göre - her tweet ayrı bir container'da
            const tweetContainers = $('div.p-4.hover\\:bg-gray-50');
            
            // Sadece ilk tweet'i al (en son tweet)
            const firstTweet = tweetContainers.first();
            
            if (firstTweet.length > 0) {
                let text = '';
                let images = [];
                let tweetId = '';
                
                // Tweet metnini al - p.whitespace-pre-line içinde
                const tweetText = firstTweet.find('p.whitespace-pre-line').first().text().trim();
                
                // RT kontrolü - metin "RT @" ile başlıyorsa atla
                if (tweetText && tweetText.startsWith('RT @')) {
                    console.log(`⏭️ Skipping RT from @${username}`);
                    return [];
                }
                
                text = tweetText;
                
                // Tweet ID'sini al - href="/username/status/ID" formatında
                const statusLink = firstTweet.find('a[href*="/status/"]').first().attr('href');
                if (statusLink) {
                    const match = statusLink.match(/status\/(\d+)/);
                    if (match) {
                        tweetId = match[1];
                    }
                }
                
                // ID yoksa benzersiz bir ID oluştur
                if (!tweetId) {
                    tweetId = `${username}_${Date.now()}`;
                }
                
                // Görselleri al - img taglarından
                firstTweet.find('img[alt="Tweet media"]').each((i, img) => {
                    const src = $(img).attr('src');
                    if (src && src.includes('pbs.twimg.com')) {
                        // Video thumbnail'larını normal görsellerden ayır
                        if (src.includes('amplify_video_thumb') || src.includes('ext_tw_video_thumb')) {
                            // Video thumbnail ise pas geç (opsiyonel: video desteği eklenebilir)
                            return;
                        }
                        
                        let imgUrl = src;
                        // Yüksek kaliteli görsel için
                        if (!imgUrl.includes('name=')) {
                            imgUrl = imgUrl + (imgUrl.includes('?') ? '&' : '?') + 'name=large';
                        } else {
                            imgUrl = imgUrl.replace(/name=\w+/, 'name=large');
                        }
                        images.push(imgUrl);
                    }
                });
                
                // Eğer görsel yoksa media linkleri de kontrol et
                if (images.length === 0) {
                    firstTweet.find('img[src*="pbs.twimg.com/media"]').each((i, img) => {
                        const src = $(img).attr('src');
                        if (src) {
                            let imgUrl = src;
                            if (!imgUrl.includes('name=')) {
                                imgUrl = imgUrl + (imgUrl.includes('?') ? '&' : '?') + 'name=large';
                            } else {
                                imgUrl = imgUrl.replace(/name=\w+/, 'name=large');
                            }
                            if (!images.includes(imgUrl)) {
                                images.push(imgUrl);
                            }
                        }
                    });
                }
                
                // Sadece görsel içeren tweetleri döndür
                if (text && images.length > 0) {
                    tweets.push({
                        id: tweetId,
                        text: text,
                        images: images,
                        username: username
                    });
                }
            }

            return tweets;
            
        } catch (error) {
            console.error(`❌ Error fetching @${username}: ${error.message}`);
            if (error.response) {
                console.error(`Response status: ${error.response.status}`);
            }
            return [];
        }
    }

    isNewTweet(username, tweetId) {
        const lastId = this.lastTweets.get(username);
        if (!lastId) {
            return true;
        }
        return tweetId !== lastId;
    }

    updateLastTweet(username, tweetId) {
        this.lastTweets.set(username, tweetId);
        this.saveLastTweets();
    }

    cleanText(text) {
        // RT kontrolü - zaten scraper'da filtreleniyor ama yine de kontrol et
        if (text.startsWith('RT @')) {
            return '';
        }
        
        // Kullanıcı adlarını temizle (@username)
        text = text.replace(/@[\w]+/g, '');
        
        // Hashtag'leri temizle (#hashtag)
        text = text.replace(/#[\w]+/g, '');
        
        // URL'leri temizle
        text = text.replace(/https?:\/\/[^\s]+/g, '');
        text = text.replace(/t\.co\/[^\s]+/g, '');
        
        // HTML entity'lerini düzelt
        text = text.replace(/&quot;/g, '"');
        text = text.replace(/&#x27;/g, "'");
        text = text.replace(/&amp;/g, '&');
        text = text.replace(/&lt;/g, '<');
        text = text.replace(/&gt;/g, '>');
        
        // Çoklu boşlukları tek boşluğa çevir
        text = text.replace(/\s+/g, ' ');
        text = text.trim();
        
        return text;
    }

    shouldSkipTweet(text) {
        // RT'leri atla
        if (text.startsWith('RT @')) {
            return true;
        }
        
        // İşbirliği ve reklam içeriklerini atla
        const skipPatterns = [
            /#i[şs]birli[ğg]i/i,
            /#isbirligi/i,
            /#işbirliği/i,
            /\breklam\b/i,
            /\bsponsor\b/i,
            /\bsponsored\b/i,
            /\bad\b/i,
            /\badvertisement\b/i
        ];
        
        return skipPatterns.some(pattern => pattern.test(text));
    }
}

module.exports = TwitterViewerScraper;