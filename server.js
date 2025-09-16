
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const port = 3000;

// API Key Check
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey || apiKey === 'AIzaSyA6RNcVlWR1JJmGX5RrTaCpTYpdWN3yfRg') {
    console.error("ERROR: Gemini API key is missing or is still the placeholder.");
    console.error("Please update the .env file with your actual API key and restart the server.");
}

// Middleware
app.use(bodyParser.json());
app.use(express.static('public'));

// Initialize Gemini
const genAI = new GoogleGenerativeAI(apiKey);

// In-memory cache
const appraisalCache = new Map();

app.post('/appraise', async (req, res) => {
    const { domain } = req.body;

    if (!domain) {
        return res.status(400).json({ error: 'Domain name is required' });
    }

    // Check cache first
    if (appraisalCache.has(domain)) {
        console.log(`Cache hit for: ${domain}`);
        return res.json(appraisalCache.get(domain));
    }

    console.log(`Cache miss for: ${domain}. Calling API.`);
    try {
        // Updated to a flash model as requested
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-latest"});

        const prompt = `Appraise the domain name: ${domain}. 
        Provide a likely valuation in USD and a brief explanation of the factors that influenced the valuation. 
        The output MUST be a valid JSON object with two keys: "value" (string, e.g., "$1,500") and "reasoning" (string).
        Do not wrap the JSON in markdown or any other characters.`;

        const result = await model.generateContent(prompt);

        // Add robust error handling
        if (!result.response) {
            console.error('--- GEMINI API CALL FAILED ---');
            console.error('Prompt:', prompt);
            console.error('Full API Result:', JSON.stringify(result, null, 2));
            throw new Error('No response from Gemini API. Check logs for details.');
        }

        const response = await result.response;
        const text = await response.text();
        
        let jsonResponse;
        try {
            // The response from the API should be a clean JSON string.
            jsonResponse = JSON.parse(text);
        } catch (parseError) {
            console.error('--- FAILED TO PARSE GEMINI RESPONSE ---');
            console.error('Raw Text:', text);
            console.error('Parse Error:', parseError);
            // Throw a new error to be caught by the outer catch block
            throw new Error('Invalid JSON response received from the API.');
        }

        // Store in cache
        appraisalCache.set(domain, jsonResponse);

        res.json(jsonResponse);

    } catch (error) {
        console.error('--- ERROR DURING APPRAISAL ---');
        console.error('Domain:', domain);
        console.error('Error:', error);
        res.status(500).json({ error: 'Failed to get appraisal. Check the server console for detailed logs.' });
    }
});

app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
});
