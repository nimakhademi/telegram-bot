// const { text } = require('express');
// const TelegramBot = require('node-telegram-bot-api');

// const TOKEN = '8638819076:AAHoUKcd8KN9hUsjSJAgyt76nmkTCqX5cHw';

// const bot = new TelegramBot(TOKEN, { polling: true });

// bot.onText(/\/start/, (msg) => {
//   bot.sendMessage(msg.chat.id,'سلام دختر خانوم عاشقتم میدونی که!');
// });

// console.log('ربات روشنه...');

////
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

// ==================== تنظیمات ====================
const TOKEN = '8638819076:AAHoUKcd8KN9hUsjSJAgyt76nmkTCqX5cHw'; // از @BotFather بگیر

// لیست ارزهایی که میخوای دنبال کنی (نام مستعار دلخواه برای نمایش)
const myCoins = {
    'BTC': 'Bitcoin',
    'ETH': 'Ethereum',
    'BNB': 'Binance Coin',
    'SOL': 'Solana',
    'XRP': 'Ripple'
};

// انتخاب API (true=Binance, false=CoinGecko)
const USE_BINANCE = true;

// ==================== توابع دریافت قیمت ====================

// دریافت قیمت از بایننس (سریع‌تر و بدون نیاز به API Key)
async function getPriceBinance(symbol) {
    try {
        const url = `https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`;
        const response = await axios.get(url, { timeout: 5000 });
        return {
            price: parseFloat(response.data.price),
            exchange: 'Binance'
        };
    } catch (error) {
        console.log(`❌ خطا در دریافت ${symbol} از بایننس:`, error.message);
        return null;
    }
}

// دریافت قیمت از CoinGecko (پوشش بیشتر ارزها)
async function getPriceCoinGecko(coinId) {
    try {
        const url = `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd&include_24hr_change=true`;
        const response = await axios.get(url, { timeout: 5000 });
        
        if (response.data[coinId]) {
            return {
                price: response.data[coinId].usd,
                change24h: response.data[coinId].usd_24h_change,
                exchange: 'CoinGecko'
            };
        }
        return null;
    } catch (error) {
        console.log(`❌ خطا در دریافت ${coinId} از CoinGecko:`, error.message);
        return null;
    }
}

// تابع اصلی دریافت قیمت (بر اساس تنظیمات)
async function getPrice(coinSymbol, coinName) {
    if (USE_BINANCE) {
        // بایننس: symbol مثل BTCUSDT
        const result = await getPriceBinance(coinSymbol);
        if (result) {
            return {
                name: coinName,
                symbol: coinSymbol,
                price: result.price,
                change24h: null,
                exchange: result.exchange
            };
        }
        return null;
    } else {
        // CoinGecko: map کردن اسم‌ها (باید اسامی استاندارد رو بدونی)
        const coinGeckoIds = {
            'BTC': 'bitcoin',
            'ETH': 'ethereum',
            'BNB': 'binancecoin',
            'SOL': 'solana',
            'XRP': 'ripple'
        };
        
        const coinId = coinGeckoIds[coinSymbol];
        if (!coinId) return null;
        
        const result = await getPriceCoinGecko(coinId);
        if (result) {
            return {
                name: coinName,
                symbol: coinSymbol,
                price: result.price,
                change24h: result.change24h,
                exchange: result.exchange
            };
        }
        return null;
    }
}

// دریافت همه قیمت‌ها به صورت همزمان
async function getAllPrices() {
    const promises = Object.entries(myCoins).map(([symbol, name]) => 
        getPrice(symbol, name)
    );
    
    const results = await Promise.all(promises);
    return results.filter(r => r !== null);
}

// ==================== ربات تلگرام ====================

const bot = new TelegramBot(TOKEN, { polling: true });

// فرمان /start
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const welcomeMessage = `
🚀 به ربات قیمت رمز ارزها خوش آمدی!

📊 ارزهای فعال در حال حاضر:
${Object.entries(myCoins).map(([symbol, name]) => `• ${name} (${symbol})`).join('\n')}

🔧 دستورات موجود:
/price - نمایش قیمت همه ارزها
/price {symbol} - نمایش قیمت یک ارز خاص (مثال: /price BTC)
/help - راهنما

💡 منبع داده: ${USE_BINANCE ? 'Binance' : 'CoinGecko'}
    `;
    bot.sendMessage(chatId, welcomeMessage);
});

// فرمان /help
bot.onText(/\/help/, (msg) => {
    const chatId = msg.chat.id;
    const helpMessage = `
📖 راهنمای استفاده:

🔹 /price - نمایش قیمت لحظه‌ای همه ارزهای لیست شما
🔹 /price BTC - نمایش قیمت بیت‌کوین (می‌توانید ETH, BNB, SOL, XRP را جایگزین کنید)
🔹 /start - منوی اصلی

✅ ربات هر 5 دقیقه یکبار خودکار قیمت‌ها را به‌روز می‌کند (قابل تنظیم در کد)
    `;
    bot.sendMessage(chatId, helpMessage);
});

// فرمان /price (بدون آرگومان = همه ارزها)
bot.onText(/\/price(?:\s+(.+))?/, async (msg, match) => {
    const chatId = msg.chat.id;
    const args = match[1]; // ارز درخواستی (مثلاً BTC)
    
    // ارسال پیام "در حال دریافت..."
    const loadingMsg = await bot.sendMessage(chatId, '⏳ در حال دریافت قیمت‌ها...');
    
    try {
        if (args) {
            // نمایش یک ارز خاص
            const symbol = args.toUpperCase();
            const name = myCoins[symbol];
            
            if (!name) {
                await bot.editMessageText(
                    `❌ ارز ${symbol} در لیست شما نیست! \nلیست موجود: ${Object.keys(myCoins).join(', ')}`,
                    { chat_id: chatId, message_id: loadingMsg.message_id }
                );
                return;
            }
            
            const data = await getPrice(symbol, name);
            if (data) {
                const changeText = data.change24h ? 
                    `\n📈 تغییر ۲۴ ساعته: ${data.change24h > 0 ? '+' : ''}${data.change24h.toFixed(2)}%` : '';
                
                const message = `
💰 ${data.name} (${data.symbol})
💵 قیمت: $${data.price.toLocaleString()}
${changeText}
🕐 منبع: ${data.exchange}
📅 ${new Date().toLocaleTimeString('fa-IR')}
                `;
                await bot.editMessageText(message, { chat_id: chatId, message_id: loadingMsg.message_id });
            } else {
                await bot.editMessageText('❌ خطا در دریافت قیمت. لطفاً دوباره تلاش کنید.', 
                    { chat_id: chatId, message_id: loadingMsg.message_id });
            }
        } else {
            // نمایش همه ارزها
            const prices = await getAllPrices();
            
            if (prices.length === 0) {
                await bot.editMessageText('❌ خطا در دریافت قیمت‌ها. ممکن است محدودیت API خورده باشید.',
                    { chat_id: chatId, message_id: loadingMsg.message_id });
                return;
            }
            
            let message = '📊 **قیمت لحظه‌ای ارزها:**\n\n';
            for (const coin of prices) {
                message += `🪙 **${coin.name} (${coin.symbol})**\n`;
                message += `💵 $${coin.price.toLocaleString()}\n`;
                if (coin.change24h) {
                    const emoji = coin.change24h > 0 ? '📈' : '📉';
                    message += `${emoji} تغییر: ${coin.change24h > 0 ? '+' : ''}${coin.change24h.toFixed(2)}%\n`;
                }
                message += `───────────\n`;
            }
            message += `🕐 آخرین به‌روزرسانی: ${new Date().toLocaleTimeString('fa-IR')}`;
            
            await bot.editMessageText(message, { 
                chat_id: chatId, 
                message_id: loadingMsg.message_id,
                parse_mode: 'Markdown'
            });
        }
    } catch (error) {
        console.error('خطا در پردازش درخواست:', error);
        await bot.editMessageText('❌ خطای داخلی ربات. لطفاً بعداً تلاش کنید.',
            { chat_id: chatId, message_id: loadingMsg.message_id });
    }
});

// ==================== ارسال خودکار قیمت هر 5 دقیقه ====================
let lastMessageId = {}; // برای مدیریت پیام‌های تکراری

async function autoSendPrices() {
    const prices = await getAllPrices();
    
    if (prices.length === 0) return;
    
    let message = '🔔 **به‌روزرسانی خودکار قیمت‌ها:**\n\n';
    for (const coin of prices) {
        message += `🪙 ${coin.name}: $${coin.price.toLocaleString()}\n`;
    }
    message += `\n⏰ ${new Date().toLocaleTimeString('fa-IR')}`;
    
    // ارسال به همه چت‌هایی که ربات در آنها فعال است (در اینجا فقط به یک چت خاص)
    // برای سادگی، می‌توانی CHAT_ID را ثابت بگیری
    const MY_CHAT_ID = 'آیدی_چت_خود_را_اینجا_بذار'; // از @userinfobot بگیر
    
    if (MY_CHAT_ID && MY_CHAT_ID !== 'آیدی_چت_خود_را_اینجا_بذار') {
        try {
            await bot.sendMessage(MY_CHAT_ID, message);
        } catch (err) {
            console.log('خطا در ارسال خودکار:', err.message);
        }
    }
}

// هر 5 دقیقه یکبار ارسال خودکار (300000 میلی‌ثانیه)
setInterval(autoSendPrices, 5 * 60 * 1000);

// ==================== راه‌اندازی ====================
console.log('🤖 ربات روشن شد!');
console.log(`📊 منبع داده: ${USE_BINANCE ? 'Binance' : 'CoinGecko'}`);
console.log(`🪙 ارزهای فعال: ${Object.keys(myCoins).join(', ')}`);
