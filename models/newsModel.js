/*const fs = require('fs').promises;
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
};*/

const pool = require('../db'); // Tvoja PostgreSQL konekcija

// Get all news, optionally filtered by year
exports.getAllNews = async (year = null) => {
  try {
    const params = [];
    let where = '';
    if (year) {
      params.push(year);
      where = 'WHERE year = $1';
    }
    const result = await pool.query(
      `SELECT * FROM news ${where} ORDER BY date DESC`,
      params
    );
    return result.rows;
  } catch (err) {
    console.error('Error fetching news:', err);
    throw err;
  }
};

// Add news
exports.addNews = async (title, content, description, image, author, year = null, showInSlideshow = true) => {
  try {
    const query = `
      INSERT INTO news (title, content, description, image, author, date, year, show_in_slideshow)
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, $6, $7)
      RETURNING *
    `;
    const values = [title, content, description || '', image || '', author, year, showInSlideshow];
    const result = await pool.query(query, values);
    return result.rows[0];
  } catch (err) {
    console.error('Error adding news:', err);
    throw err;
  }
};

// Delete news
exports.deleteNews = async (newsId) => {
  try {
    // First get the news to delete image file
    const getQuery = 'SELECT * FROM news WHERE id = $1';
    const newsResult = await pool.query(getQuery, [newsId]);
    
    if (newsResult.rows.length === 0) {
      return null;
    }
    
    const deletedNews = newsResult.rows[0];
    
    // Delete image file if exists
    if (deletedNews.image) {
      const fs = require('fs').promises;
      const path = require('path');
      
      let imagePath;
      if (deletedNews.image.startsWith('/')) {
        imagePath = path.join(__dirname, '../uploads2', deletedNews.image);
      } else {
        imagePath = path.join(__dirname, '../uploads2/news-images', deletedNews.image);
      }
      
      try {
        await fs.unlink(imagePath);
        console.log('Deleted image file:', imagePath);
      } catch (err) {
        console.log('Image file not found or already deleted:', err.message);
      }
    }
    
    // Delete from database
    const deleteQuery = 'DELETE FROM news WHERE id = $1 RETURNING *';
    const deleteResult = await pool.query(deleteQuery, [newsId]);
    
    return deleteResult.rows[0];
  } catch (err) {
    console.error('Error deleting news:', err);
    throw err;
  }
};

// Update news
exports.updateNews = async (newsId, { title, content, description, author, image, show_in_slideshow }) => {
  try {
    const query = `
      UPDATE news
      SET title = $1, content = $2, description = $3, author = $4, image = COALESCE($5, image),
          show_in_slideshow = $6
      WHERE id = $7
      RETURNING *
    `;
    const result = await pool.query(query, [title, content, description || '', author, image || null, show_in_slideshow !== false, newsId]);
    return result.rows[0] || null;
  } catch (err) {
    console.error('Error updating news:', err);
    throw err;
  }
};

