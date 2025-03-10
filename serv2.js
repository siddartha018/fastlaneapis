import { ChatGroq } from "@langchain/groq";
import { RetrievalQAChain } from "langchain/chains";
import { AstraDBVectorStore } from "@langchain/community/vectorstores/astradb";
import { OpenAIEmbeddings } from "@langchain/openai";
import express from "express";
import dotenv from "dotenv";
dotenv.config();
const app = express();
app.use(express.json());

// Initialize ChatGroq
const groq = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  temperature: 0, // Optional: Set temperature for deterministic responses
});

// Initialize embeddings
const embeddings = new OpenAIEmbeddings({
  openAIApiKey: process.env.OPENAI_API_KEY,
});

// Astra DB configuration
const astraConfig = {
  token: process.env.ASTRA_DB_APPLICATION_TOKEN,
  endpoint: process.env.ASTRA_DB_ENDPOINT,
  collection: process.env.ASTRA_DB_COLLECTION || "coll1",
  collectionOptions: {
    vector: {
      dimension: 1536, // OpenAI embeddings dimension
      metric: "cosine",
    },
  },
};

// Initialize the vector store from existing embeddings
const vectorStore = new AstraDBVectorStore(embeddings, astraConfig);

// Stream the response
app.post("/api/ask", async (req, res) => {
  const { topic, subtopic } = req.body;

  if (!vectorStore) {
    return res.status(500).json({ error: "Vector store not initialized" });
  }

  try {
    // Create a retrieval chain
    const chain = RetrievalQAChain.fromLLM(groq, vectorStore.asRetriever());

    // Set headers for streaming
    res.setHeader("Content-Type", "text/plain");
    res.setHeader("Transfer-Encoding", "chunked");

    // Query the LLM and stream the response
    const response = await chain.call({
      query: `Tell me about ${subtopic} in ${topic} clearly and with some codes also`,
      stream: true, // Enable streaming
    });

    // Stream the response to the client
    for await (const chunk of response) {
      res.write(chunk.text);
    }

    // End the response
    res.end();
  } catch (error) {
    console.error("Error querying LLM:", error);
    res.status(500).json({ error: "Failed to query LLM" });
  }
});

// Start the server
const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});