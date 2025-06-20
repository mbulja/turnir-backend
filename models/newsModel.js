const fs = require('fs').promises;
const path = require('path');

const NEWS_FILE = path.join(__dirname, '../data/news.json');

// Make sure the data directory and file exist
const ensureDataFile = async () => {
  try {
    await fs.access(NEWS_FILE);
  } catch (err) {
    // File doesn't exist, create it
    const dataDir = path.dirname(NEWS_FILE);
    try {
      await fs.mkdir(dataDir, { recursive: true });
    } catch (mkdirErr) {
      // Directory might already exist
    }
    await fs.writeFile(NEWS_FILE, '[]');
  }
};

// Get all news
exports.getAllNews = async () => {
  try {
    await ensureDataFile();
    const data = await fs.readFile(NEWS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading news file:', err);
    return [];
  }
};

// Add news
exports.addNews = async (title, content, description, image, author) => {
  try {
    const news = await this.getAllNews();
    const newNews = {
      id: Date.now(), // Simple ID generation
      title: title,
      content: content,
      description: description || '',
      author: author,
      date: new Date().toISOString(),
      image: image || ''
    };
    
    news.unshift(newNews); // Add to beginning
    await fs.writeFile(NEWS_FILE, JSON.stringify(news, null, 2));
    return newNews;
  } catch (err) {
    throw err;
  }
};
exports.deleteNews = async (newsId) => {
  try {
    const news = await this.getAllNews();
    const newsIndex = news.findIndex(item => item.id === parseInt(newsId));
    
    if (newsIndex === -1) {
      return null;
    }
    
    const deletedNews = news[newsIndex];
    
    // Delete image file if exists
    if (deletedNews.image) {
      // Handle both old format and new format (/public/news-images/filename)
      let imagePath;
      if (deletedNews.image.startsWith('/public/')) {
        imagePath = path.join(__dirname, '..', deletedNews.image);
      } else {
        // Just filename - assume it's in news-images folder
        imagePath = path.join(__dirname, '../public/news-images', deletedNews.image);
      }
      
      try {
        await fs.unlink(imagePath);
        console.log('Deleted image file:', imagePath);
      } catch (err) {
        console.log('Image file not found or already deleted:', err.message);
      }
    }
    
    news.splice(newsIndex, 1);
    await fs.writeFile(NEWS_FILE, JSON.stringify(news, null, 2));
    return deletedNews;
  } catch (err) {
    throw err;
  }
};
