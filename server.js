require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const puppeteer = require('puppeteer');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));  // For serving frontend files

// AI refinement function (using xAI Grok API or fallback to OpenAI)
async function refineQueryWithAI(query) {
  try {
    const response = await axios.post('https://api.openai.com/v1/chat/completions', {  // Or use OpenAI endpoint: https://api.openai.com/v1/chat/completions
      model: 'gpt-3.5-turbo',  // Or 'gpt-3.5-turbo' for OpenAI
      messages: [{ role: 'user', content: `Refine this search query for free educational past papers and materials: "${query}". Output only the refined query.` }]
    }, {
      headers: { Authorization: `Bearer ${process.env.AI_API_KEY}` }
    });
    return response.data.choices[0].message.content.trim();
  } catch (error) {
    console.error('AI error:', error);
    return query;  // Fallback to original query
  }
}

// Scrape function (example for PastPapers.co; add more sites as needed)
async function scrapeForMaterials(query) {
  const results = [];
  const refinedQuery = await refineQueryWithAI(query);
  const searchUrl = `https://pastpapers.wiki/search?q=${encodeURIComponent(refinedQuery)}`;  // Example site; replace if needed

  try {
    // Use Puppeteer for dynamic sites
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.goto(searchUrl, { waitUntil: 'networkidle2' });
    const html = await page.content();
    await browser.close();

    const $ = cheerio.load(html);
    $('a[href$=".pdf"], a[href*="download"]').each((i, elem) => {  // Find PDF/download links
      const title = $(elem).text().trim() || 'Untitled';
      const link = $(elem).attr('href');
      if (link && link.startsWith('http')) {  // Ensure full URL
        results.push({ title, link });
      }
    });
  } catch (error) {
    console.error('Scraping error:', error);
  }

  // Add more scrapers here, e.g., for another site:
  // const anotherUrl = `https://freeexampapers.com/search?q=${refinedQuery}`;
  // ... similar code ...

  return results.slice(0, 10);  // Limit to 10 results
}

// API endpoint for search
app.post('/search', async (req, res) => {
  const { query } = req.body;
  if (!query) return res.status(400).json({ error: 'Query required' });
  const results = await scrapeForMaterials(query);
  res.json(results);
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});