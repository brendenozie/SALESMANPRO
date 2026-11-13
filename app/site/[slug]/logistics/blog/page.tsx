'use client';

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { 
  CalendarIcon, 
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";

const loader = ({ src, width, quality }: { src: string; width: number; quality?: number }) =>
  src.startsWith("http") || src.startsWith("/") ? `${src}?w=${width}&q=${quality || 75}` : src;

export default function BlogPage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const { storeFormData } = useStoreContext();
  const { themeSettings, id: companyId } = storeFormData || {};
  const primaryColor = themeSettings?.primaryColor || "#f7941d";

  const [posts, setPosts] = useState<any[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const loadBlogs = async () => {
      if (!companyId) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/site/blogs?companyId=${encodeURIComponent(companyId)}&limit=18`);
        const json = await res.json();
        if (active && res.ok) {
          const list = json?.data?.results || json?.blogs || [];
          setPosts(list);
        }
      } catch (e) {
        console.error("[LogisticsBlog] Failed to load blogs", e);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadBlogs();
    return () => {
      active = false;
    };
  }, [companyId]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    posts.forEach((p) => {
      if (p.category) set.add(p.category);
      (p.categories || []).forEach((c: string) => set.add(c));
    });
    return Array.from(set).slice(0, 6);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    if (activeCategory === "All") return posts;
    return posts.filter(
      (p) => p.category === activeCategory || (p.categories || []).includes(activeCategory)
    );
  }, [posts, activeCategory]);

  const featuredPost = filteredPosts[0] || null;
  const regularPosts = filteredPosts.slice(1);

  return (
    <div className="min-h-screen bg-slate-50 selection:bg-slate-900 selection:text-white">
      
      {/* --- HERO SECTION --- */}
      <section className="pt-32 pb-20 lg:pt-48 lg:pb-32 bg-white relative overflow-hidden">
        {/* Background Accents */}
        <div className="absolute top-0 left-0 w-1/3 h-full bg-slate-50/80 skew-x-12 -translate-x-1/3 -z-10" />
        <div 
          className="absolute bottom-10 right-10 w-96 h-96 rounded-full blur-[120px] -z-10 opacity-10" 
          style={{ backgroundColor: primaryColor }}
        />

        <div className="container mx-auto px-6 lg:px-12">
          <div className="max-w-4xl">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="inline-flex items-center gap-3 px-5 py-2 rounded-full mb-8"
              style={{ backgroundColor: `${primaryColor}1A`, color: primaryColor }}
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: primaryColor }}></span>
                <span className="relative inline-flex rounded-full h-2 w-2" style={{ backgroundColor: primaryColor }}></span>
              </span>
              <span className="text-[10px] font-black uppercase tracking-[0.3em]">Insights & Industry News</span>
            </motion.div>

            <h1 className="text-6xl md:text-8xl font-black text-slate-950 leading-[0.9] tracking-tighter uppercase italic mb-8">
              Beyond <br />
              <span className="text-transparent" style={{ WebkitTextStroke: '1.5px #0f172a' }}>Headlines</span>
            </h1>
            
            <p className="text-slate-600 leading-relaxed text-xl font-medium italic border-l-4 pl-6 max-w-2xl" style={{ borderColor: primaryColor }}>
              Architecting the conversation around global trade, supply chain innovation, and the future of movement.
            </p>
          </div>
        </div>
      </section>

      {/* --- FEATURED POST --- */}
      {featuredPost && (
        <section className="pb-24">
          <div className="container mx-auto px-6 lg:px-12">
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="relative grid grid-cols-1 lg:grid-cols-12 bg-white rounded-[2.5rem] shadow-2xl overflow-hidden group border border-slate-100"
            >
              <div className="lg:col-span-7 relative h-[400px] lg:h-full overflow-hidden bg-slate-100">
                {featuredPost.coverImage ? (
                  <Image 
                    src={featuredPost.coverImage} 
                    alt={featuredPost.title}
                    fill
                    className="object-cover transition-transform duration-1000 group-hover:scale-105"
                    loader={loader}
                  />
                ) : null}
                <div className="absolute top-6 left-6">
                  <span className="bg-slate-950 text-white px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest">
                    Featured Article
                  </span>
                </div>
              </div>
              
              <div className="lg:col-span-5 p-10 lg:p-16 flex flex-col justify-center space-y-6">
                <div className="flex items-center gap-4 text-slate-400 text-xs font-bold uppercase tracking-widest">
                  <span style={{ color: primaryColor }}>{featuredPost.category || featuredPost.categories?.[0] || "Insights"}</span>
                  <span>/</span>
                  <span>{new Date(featuredPost.publishedAt || featuredPost.createdAt).toLocaleDateString()}</span>
                </div>
                <h2 className="text-3xl lg:text-5xl font-black text-slate-950 leading-tight uppercase italic">
                  {featuredPost.title}
                </h2>
                <p className="text-slate-500 leading-relaxed text-lg">
                  {featuredPost.excerpt}
                </p>
                <Link
                  href={`/site/${slug}/blog/listings/${featuredPost.id}`}
                  className="inline-flex items-center gap-3 text-slate-900 font-black text-sm uppercase tracking-widest group/btn"
                >
                  Read Article 
                  <ArrowRightIcon className="w-5 h-5 transition-transform group-hover/btn:translate-x-2" style={{ color: primaryColor }} />
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      )}

      {/* --- BLOG GRID --- */}
      <section className="py-24 bg-white">
        <div className="container mx-auto px-6 lg:px-12">
          
          {/* Header & Filter Accents */}
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-8">
            <div>
              <h3 className="text-3xl font-black text-slate-950 uppercase italic mb-2">Latest Insights</h3>
              <div className="h-1.5 w-20 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button 
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-6 py-2 rounded-full border text-xs font-bold uppercase tracking-widest transition-colors ${
                    activeCategory === cat
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 hover:border-slate-900"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="text-slate-500 text-sm">Loading published articles...</p>
          ) : regularPosts.length === 0 && !featuredPost ? (
            <p className="text-slate-500 text-sm">No published articles yet.</p>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
            {regularPosts.map((post, idx) => (
              <Link key={post.id} href={`/site/${slug}/blog/listings/${post.id}`}>
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.1 }}
                className="group flex flex-col"
              >
                {/* Image Masonry Accent */}
                <div className="relative mb-6">
                  <div 
                    className="absolute -inset-2 border-2 rounded-[2rem] -z-10 translate-x-2 translate-y-2 group-hover:translate-x-1 group-hover:translate-y-1 transition-transform duration-500" 
                    style={{ borderColor: `${primaryColor}33` }}
                  />
                  <div className="rounded-[1.5rem] overflow-hidden aspect-video shadow-lg relative bg-slate-100 border-4 border-white">
                    {post.coverImage ? (
                      <Image 
                        src={post.coverImage} 
                        alt={post.title} 
                        fill 
                        loader={loader}
                        className="object-cover group-hover:scale-110 transition-transform duration-700"
                      />
                    ) : null}
                  </div>
                </div>

                {/* Content */}
                <div className="space-y-4 px-2">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span style={{ color: primaryColor }}>{post.category || post.categories?.[0] || "Insights"}</span>
                    <div className="flex items-center gap-2">
                      <CalendarIcon className="w-3 h-3" />
                      {new Date(post.publishedAt || post.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  
                  <h4 className="text-xl font-black text-slate-950 leading-snug uppercase italic group-hover:text-slate-800 transition-colors">
                    {post.title}
                  </h4>
                  
                  <p className="text-slate-500 text-sm leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-slate-200" />
                      <span className="text-[10px] font-bold text-slate-900 uppercase">{post.author?.name || post.authorName || "Editorial"}</span>
                    </div>
                    <ArrowRightIcon className="w-4 h-4 -rotate-45 group-hover:rotate-0 transition-transform" style={{ color: primaryColor }} />
                  </div>
                </div>
              </motion.div>
              </Link>
            ))}
          </div>
          )}

          {/* View All Archive */}
          <div className="mt-24 text-center">
            <Link
              href={`/site/${slug}/blog/listings`}
              className="inline-flex items-center justify-center h-16 px-12 bg-slate-950 text-white font-black text-xs uppercase tracking-[0.2em] rounded-full hover:shadow-2xl transition-all"
            >
              Browse All Articles
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}