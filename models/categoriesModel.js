const pool = require('../db');

exports.getAllCategories = async () => {
  const result = await pool.query(
    `SELECT * FROM categories ORDER BY name`
  );
  return result.rows;
};

exports.insertCategory = async (categoryName) => {
  const result = await pool.query(
    `INSERT INTO categories (name)
     VALUES ($1)
     RETURNING *`,
    [categoryName]
  );
  return result.rows[0];
};

exports.updateCategory = async (categoryId, categoryName) => {
  const result = await pool.query(
    `UPDATE categories 
     SET name = $1
     WHERE category_id = $2
     RETURNING *`,
    [categoryName, categoryId]
  );
  return result.rows[0];
};

exports.deleteCategory = async (categoryId) => {
  const result = await pool.query(
    `DELETE FROM categories 
     WHERE category_id = $1
     RETURNING *`,
    [categoryId]
  );
  return result.rows[0];
};

exports.getCategoryById = async (categoryId) => {
  const result = await pool.query(
    `SELECT * FROM categories WHERE category_id = $1`,
    [categoryId]
  );
  return result.rows[0];
};
