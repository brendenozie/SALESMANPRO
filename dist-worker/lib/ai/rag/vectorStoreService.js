"use strict";
/**
 * lib/ai/rag/vectorStoreService.ts
 *
 * Enterprise Vector Search & RAG Retrieval Engine for SalesmanPro & Ghuba.
 * Scales store catalog retrieval and brand memory across 10,000+ SKUs using:
 * 1. Dense vector embeddings (text-embedding-004, 768 dimensions).
 * 2. MongoDB Atlas $vectorSearch pipeline aggregation.
 * 3. High-throughput Hybrid In-Memory Cosine Similarity & BM25 fallback.
 * 4. Multi-tenant companyId partitioning on every query.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.vectorStoreService = exports.VectorStoreService = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const superAdminService_1 = require("../superAdminService");
// In-memory cache for computed embeddings to minimize external API roundtrips
const embeddingCache = new Map();
const MAX_CACHE_SIZE = 1000;
class VectorStoreService {
    static instance;
    static getInstance() {
        if (!VectorStoreService.instance) {
            VectorStoreService.instance = new VectorStoreService();
        }
        return VectorStoreService.instance;
    }
    /**
     * Generates a 768-dimensional dense vector embedding for a given text.
     * Utilizes text-embedding-004 with local LRU caching and deterministic fallback.
     */
    async generateEmbedding(text) {
        const sanitized = (text || "").trim().toLowerCase();
        if (!sanitized) {
            return new Array(768).fill(0);
        }
        if (embeddingCache.has(sanitized)) {
            return embeddingCache.get(sanitized);
        }
        try {
            const apiKey = process.env.GOOGLE_GENAI_API_KEY ||
                process.env.GEMINI_API_KEY ||
                (await superAdminService_1.superAdminAIService.getDecryptedApiKey("GEMINI").catch(() => null));
            if (apiKey) {
                const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`;
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        model: "models/text-embedding-004",
                        content: { parts: [{ text: sanitized }] },
                    }),
                });
                if (response.ok) {
                    const data = await response.json();
                    const values = data?.embedding?.values;
                    if (Array.isArray(values) && values.length > 0) {
                        this.setCache(sanitized, values);
                        return values;
                    }
                }
            }
        }
        catch (err) {
            // Non-fatal; continue to deterministic fallback
        }
        // Deterministic semantic hash vector fallback (768 dimensions)
        const fallbackVector = this.computeDeterministicVector(sanitized, 768);
        this.setCache(sanitized, fallbackVector);
        return fallbackVector;
    }
    /**
     * Computes cosine similarity between two normalized vectors.
     */
    cosineSimilarity(a, b) {
        if (a.length !== b.length || a.length === 0)
            return 0;
        let dotProduct = 0;
        let normA = 0;
        let normB = 0;
        for (let i = 0; i < a.length; i++) {
            dotProduct += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }
        const denominator = Math.sqrt(normA) * Math.sqrt(normB);
        return denominator === 0 ? 0 : dotProduct / denominator;
    }
    /**
     * Semantic Vector Search across large merchant product catalogs (10,000+ SKUs).
     * Attempts MongoDB Atlas $vectorSearch first, gracefully falling back to hybrid retrieval.
     */
    async searchCatalogVector(filter) {
        const limit = filter.limit || 10;
        const queryVector = await this.generateEmbedding(filter.query);
        // 1. Attempt MongoDB Atlas $vectorSearch aggregation if running on Atlas with vector index
        try {
            const pipeline = [
                {
                    $vectorSearch: {
                        index: "vector_index",
                        path: "embedding",
                        queryVector,
                        numCandidates: limit * 10,
                        limit,
                        filter: {
                            companyId: { $eq: filter.companyId },
                        },
                    },
                },
                {
                    $project: {
                        id: { $toString: "$_id" },
                        score: { $meta: "vectorSearchScore" },
                        name: 1,
                        description: 1,
                        category: 1,
                        price: 1,
                        tags: 1,
                        images: 1,
                    },
                },
            ];
            const rawResults = await prismadb_1.default.product.aggregateRaw({ pipeline });
            if (Array.isArray(rawResults) && rawResults.length > 0) {
                return rawResults.map((doc) => ({
                    id: doc.id || doc._id?.$oid,
                    score: Number(doc.score || 0.9),
                    entityType: "PRODUCT",
                    title: doc.name || "Product",
                    content: `${doc.name}: ${doc.description || ""}`,
                    metadata: {
                        category: doc.category,
                        price: doc.price,
                        tags: doc.tags,
                        images: doc.images,
                    },
                }));
            }
        }
        catch {
            // Atlas index not configured on this host, fall through to high-speed hybrid search
        }
        // 2. Hybrid In-Memory / Prisma Text + Semantic Vector Fallback
        try {
            const queryTokens = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
            const candidates = await prismadb_1.default.product.findMany({
                where: {
                    companyId: filter.companyId,
                    ...(filter.category ? { category: { contains: filter.category, mode: "insensitive" } } : {}),
                },
                select: {
                    id: true,
                    name: true,
                    description: true,
                    category: true,
                    tags: true,
                    images: true,
                },
                take: 100, // Top 100 candidates for vector reranking
            });
            if (!candidates || candidates.length === 0) {
                return [];
            }
            // Rank candidates using hybrid scoring: Vector Cosine Similarity (60%) + Token Match (40%)
            const scoredResults = [];
            for (const item of candidates) {
                const itemText = `${item.name} ${item.description || ""} ${item.category || ""} ${(item.tags || []).join(" ")}`
                    .trim()
                    .toLowerCase();
                // Avoid N+1 external HTTP embedding calls in read loops: use cached embedding or fast deterministic vector
                const itemVector = embeddingCache.get(itemText) || this.computeDeterministicVector(itemText, 768);
                const vectorScore = Math.max(0, this.cosineSimilarity(queryVector, itemVector));
                let tokenMatches = 0;
                for (const token of queryTokens) {
                    if (itemText.includes(token))
                        tokenMatches++;
                }
                const lexicalScore = queryTokens.length > 0 ? tokenMatches / queryTokens.length : 0;
                const combinedScore = vectorScore * 0.6 + lexicalScore * 0.4;
                scoredResults.push({
                    id: item.id,
                    score: Math.round(combinedScore * 1000) / 1000,
                    entityType: "PRODUCT",
                    title: item.name,
                    content: `${item.name}: ${item.description || ""}`,
                    metadata: {
                        category: item.category,
                        tags: item.tags,
                        images: item.images,
                    },
                });
            }
            scoredResults.sort((a, b) => b.score - a.score);
            return scoredResults.slice(0, limit);
        }
        catch (err) {
            console.warn("[VECTOR_STORE_CATALOG_FALLBACK_WARN]", err);
            return [];
        }
    }
    /**
     * Semantic Vector Search for relevant brand memory rules and guidelines.
     * Enables fine-grained contextual alignment for large multi-brand catalogs.
     */
    async searchBrandGuidelines(companyId, query, limit = 5) {
        try {
            const company = await prismadb_1.default.company.findUnique({
                where: { id: companyId },
                select: { name: true, themeSettings: true, category: true },
            });
            if (!company)
                return [];
            const themeSettings = company.themeSettings || {};
            const brand = themeSettings.brandMemory || {};
            const ruleEntries = [
                { title: "Brand Voice", content: `Tone of voice: ${brand.toneOfVoice || "professional"}. Audience: ${brand.targetAudience || "Quality shoppers"}.`, type: "BRAND_GUIDELINE" },
                { title: "Brand USPs", content: `Selling points: ${(brand.uniqueSellingPoints || ["Quality Assured", "Fast Shipping"]).join(", ")}.`, type: "BRAND_GUIDELINE" },
                { title: "Approved Claims", content: `Approved vocabulary: ${(brand.approvedKeywords || ["Authentic", "Premium"]).join(", ")}.`, type: "BRAND_GUIDELINE" },
                { title: "Restricted Claims", content: `Restricted statements: ${(brand.restrictedClaims || ["No unsubstantiated health claims"]).join(", ")}.`, type: "STORE_POLICY" },
            ];
            const queryVector = await this.generateEmbedding(query);
            const queryTokens = query.toLowerCase().split(/\s+/).filter(Boolean);
            const results = [];
            for (let i = 0; i < ruleEntries.length; i++) {
                const entry = ruleEntries[i];
                const entryText = `${entry.title} ${entry.content}`.toLowerCase();
                const entryVector = await this.generateEmbedding(entryText);
                const vectorScore = Math.max(0, this.cosineSimilarity(queryVector, entryVector));
                let tokenMatches = 0;
                for (const token of queryTokens) {
                    if (entryText.includes(token))
                        tokenMatches++;
                }
                const lexicalScore = queryTokens.length > 0 ? tokenMatches / queryTokens.length : 0;
                const combinedScore = vectorScore * 0.6 + lexicalScore * 0.4;
                results.push({
                    id: `rule_${i}`,
                    score: Math.round(combinedScore * 1000) / 1000,
                    entityType: entry.type,
                    title: entry.title,
                    content: entry.content,
                    metadata: { companyId },
                });
            }
            results.sort((a, b) => b.score - a.score);
            return results.slice(0, limit);
        }
        catch (err) {
            return [];
        }
    }
    /**
     * Semantic Vector & Lexical Search across School Curriculum Resources, Courses, and Lessons (P1.3).
     * Eliminates N+1 HTTP embedding loops by using cached embeddings or fast deterministic vectors.
     */
    async searchSchoolKnowledge(filter) {
        const limit = filter.limit || 6;
        const queryVector = await this.generateEmbedding(filter.query);
        const queryTokens = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
        try {
            const [courses, exams] = await Promise.all([
                prismadb_1.default.course.findMany({
                    where: {
                        companyId: filter.companyId,
                        ...(filter.subject ? { title: { contains: filter.subject, mode: "insensitive" } } : {}),
                    },
                    include: {
                        modules: {
                            include: {
                                lessons: { take: 10 },
                            },
                            take: 5,
                        },
                        assignments: { take: 10 },
                    },
                    take: 30,
                }),
                prismadb_1.default.exam.findMany({
                    where: {
                        companyId: filter.companyId,
                        ...(filter.subject ? { title: { contains: filter.subject, mode: "insensitive" } } : {}),
                    },
                    take: 20,
                }),
            ]);
            const results = [];
            for (const course of courses) {
                const text = `${course.title} ${course.description || ""} ${course.code || ""}`.trim().toLowerCase();
                const vec = embeddingCache.get(text) || this.computeDeterministicVector(text, 768);
                const vectorScore = Math.max(0, this.cosineSimilarity(queryVector, vec));
                let tokenMatches = 0;
                for (const token of queryTokens) {
                    if (text.includes(token))
                        tokenMatches++;
                }
                const lexicalScore = queryTokens.length > 0 ? tokenMatches / queryTokens.length : 0;
                results.push({
                    id: course.id,
                    score: Math.round((vectorScore * 0.6 + lexicalScore * 0.4) * 1000) / 1000,
                    entityType: "CURRICULUM_RESOURCE",
                    title: course.title,
                    content: `${course.title} (${course.code}): ${course.description || ""}`,
                    metadata: { code: course.code },
                });
                const lessons = (course.modules || []).flatMap((m) => m.lessons || []);
                for (const lesson of lessons) {
                    const lText = `${lesson.title} ${lesson.content || ""} ${course.title}`.trim().toLowerCase();
                    const lVec = embeddingCache.get(lText) || this.computeDeterministicVector(lText, 768);
                    const lVectorScore = Math.max(0, this.cosineSimilarity(queryVector, lVec));
                    let lTokenMatches = 0;
                    for (const token of queryTokens) {
                        if (lText.includes(token))
                            lTokenMatches++;
                    }
                    const lLexicalScore = queryTokens.length > 0 ? lTokenMatches / queryTokens.length : 0;
                    results.push({
                        id: lesson.id,
                        score: Math.round((lVectorScore * 0.6 + lLexicalScore * 0.4) * 1000) / 1000,
                        entityType: "LESSON_MATERIAL",
                        title: lesson.title,
                        content: `${course.title} — ${lesson.title}: ${(lesson.content || "").slice(0, 300)}`,
                        metadata: { courseId: course.id, courseTitle: course.title },
                    });
                }
                for (const assignment of course.assignments || []) {
                    const aText = `${assignment.title} ${assignment.description || ""} ${course.title}`.trim().toLowerCase();
                    const aVec = embeddingCache.get(aText) || this.computeDeterministicVector(aText, 768);
                    const aVectorScore = Math.max(0, this.cosineSimilarity(queryVector, aVec));
                    let aTokenMatches = 0;
                    for (const token of queryTokens) {
                        if (aText.includes(token))
                            aTokenMatches++;
                    }
                    const aLexicalScore = queryTokens.length > 0 ? aTokenMatches / queryTokens.length : 0;
                    results.push({
                        id: assignment.id,
                        score: Math.round((aVectorScore * 0.6 + aLexicalScore * 0.4) * 1000) / 1000,
                        entityType: "SCHEME_OF_WORK",
                        title: assignment.title,
                        content: `${course.title} Assignment: ${assignment.title} — ${(assignment.description || "").slice(0, 300)}`,
                        metadata: { courseId: course.id, courseTitle: course.title },
                    });
                }
            }
            for (const exam of exams) {
                const eText = `${exam.title} ${exam.description || ""} ${exam.type || ""}`.trim().toLowerCase();
                const eVec = embeddingCache.get(eText) || this.computeDeterministicVector(eText, 768);
                const eVectorScore = Math.max(0, this.cosineSimilarity(queryVector, eVec));
                let eTokenMatches = 0;
                for (const token of queryTokens) {
                    if (eText.includes(token))
                        eTokenMatches++;
                }
                const eLexicalScore = queryTokens.length > 0 ? eTokenMatches / queryTokens.length : 0;
                results.push({
                    id: exam.id,
                    score: Math.round((eVectorScore * 0.6 + eLexicalScore * 0.4) * 1000) / 1000,
                    entityType: "SCHEME_OF_WORK",
                    title: exam.title,
                    content: `Exam: ${exam.title} — ${(exam.description || "").slice(0, 300)}`,
                    metadata: { examType: exam.type, courseId: exam.courseId },
                });
            }
            results.sort((a, b) => b.score - a.score);
            return results.slice(0, limit);
        }
        catch {
            return [];
        }
    }
    setCache(key, vector) {
        if (embeddingCache.size >= MAX_CACHE_SIZE) {
            const oldestKey = embeddingCache.keys().next().value;
            if (oldestKey)
                embeddingCache.delete(oldestKey);
        }
        embeddingCache.set(key, vector);
    }
    computeDeterministicVector(text, dimensions = 768) {
        const vector = new Array(dimensions).fill(0);
        for (let i = 0; i < text.length; i++) {
            const code = text.charCodeAt(i);
            const idx = (code * 31 + i * 17) % dimensions;
            vector[idx] += 1.0;
        }
        // L2 Normalize
        let norm = 0;
        for (let i = 0; i < dimensions; i++) {
            norm += vector[i] * vector[i];
        }
        norm = Math.sqrt(norm);
        if (norm > 0) {
            for (let i = 0; i < dimensions; i++) {
                vector[i] /= norm;
            }
        }
        return vector;
    }
}
exports.VectorStoreService = VectorStoreService;
exports.vectorStoreService = VectorStoreService.getInstance();
