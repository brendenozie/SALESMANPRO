/**
 * lib/school/cbcConstants.ts
 *
 * Client-safe constants for Kenyan Competency-Based Curriculum (CBC / CBE).
 */

export type CbcRatingCode = "EE" | "ME" | "AE" | "BE";

export const CBC_REMARK_TEMPLATES: Record<CbcRatingCode, string[]> = {
  EE: [
    "Demonstrates exemplary mastery and initiative in collaborative inquiry.",
    "Consistently applies critical thinking beyond grade expectations.",
    "Shows exceptional grasp of concepts and assists peers with clarity.",
    "Innovative learner who creatively executes curriculum tasks.",
  ],
  ME: [
    "Meets all expected competency benchmarks with steady diligence.",
    "Consistently completes learning area tasks with satisfactory comprehension.",
    "Actively participates in class discussions and practical projects.",
    "Demonstrates good understanding of core subject concepts.",
  ],
  AE: [
    "Approaching standard; encouraged to practice problem-solving daily.",
    "Understands core concepts but needs occasional guidance on complex tasks.",
    "Shows steady effort; targeted practice will solidify mastery.",
    "Good practical participation; reading and revision recommended.",
  ],
  BE: [
    "Requires structured remedial intervention to grasp foundational skills.",
    "Needs closer teacher guidance and regular parental reinforcement at home.",
    "Encouraged to attend targeted tutoring to build confidence.",
    "Basic skills require focused revision and hands-on practice.",
  ],
};
