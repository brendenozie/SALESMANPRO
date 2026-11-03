// app/play/sing-along/[songId]/page.tsx
"use client";

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
// import { getAuthSession } from '@/lib/auth';
// import { findCompanyCached } from '@/lib/company-fetcher';


const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";;//process.env.NEXT_PUBLIC_API_URL || "/api";


// --- Sample Data (Used if API fails or song not found) ---
// This structure mimics what we'd map from your Course model
const sampleSongsData = {
  'twinkle-twinkle': {
    title: 'Twinkle, Twinkle Little Star (Sample)',
    icon: '🌟',
    audio: '/audio/twinkle.mp3',
    lyrics: [
      "Twinkle, twinkle, little star,",
      "How I wonder what you are.",
      "Up above the world so high,",
      "Like a diamond in the sky.",
      "Twinkle, twinkle, little star,",
      "How I wonder what you are."
    ]
  },
  'wheels-on-the-bus': {
    title: 'Wheels on the Bus (Sample)',
    icon: '🚌',
    audio: '/audio/wheels.mp3',
    lyrics: [
      "The wheels on the bus go round and round,",
      "Round and round, round and round.",
      "The wheels on the bus go round and round,",
      "All through the town."
    ]
  },
  'old-macdonald': {
    title: 'Old MacDonald (Sample)',
    icon: '🐷',
    audio: '/audio/macdonald.mp3',
    lyrics: [
      "Old MacDonald had a farm, E-I-E-I-O!",
      "And on his farm he had a cow, E-I-E-I-O!",
      "With a moo-moo here and a moo-moo there,",
      "Here a moo, there a moo, everywhere a moo-moo.",
      "Old MacDonald had a farm, E-I-E-I-O!"
    ]
  },
};

export default function SingAlongViewPage() {
  const params = useParams();
  const router = useRouter();
  const slug = Array.isArray(params.slug) ? params.slug[0] : (params.slug as string) || '';
  const songSlug = Array.isArray(params.songId) ? params.songId[0] : (params.songId as string) || '';

  const [currentSongData, setCurrentSongData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch song data based on songSlug
  useEffect(() => {
    const fetchSong = async () => {
      setIsLoading(true);
      setError(null);
      setCurrentSongData(null);

      // 1. Check sample songs data first
      if (sampleSongsData[songSlug as keyof typeof sampleSongsData]) {
        setCurrentSongData(sampleSongsData[songSlug as keyof typeof sampleSongsData]);
        setIsLoading(false);
        return;
      }

      // 2. Fetch from activities API
      try {
        const response = await fetch(`/api/admin/activities?companySlug=${encodeURIComponent(slug)}&type=sing-along`);
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const matched = liveActivities.find(
            (c: any) =>
              c.id === songSlug ||
              c.content?.slug === songSlug ||
              (c.title && c.title.toLowerCase().includes(String(songSlug).toLowerCase()))
          );

          if (matched) {
            setCurrentSongData({
              title: matched.title,
              icon: matched.activityType?.icon || '🎵',
              audio: matched.mediaAsset?.url || null,
              lyrics: matched.content?.lyrics || [matched.description || 'Sing along with the music!'],
            });
            setIsLoading(false);
            return;
          }
        }
      } catch (e: any) {
        console.error("Failed to fetch song from API:", e);
      }

      // 3. Fallback to default sample song
      setCurrentSongData(sampleSongsData['twinkle-twinkle']);
      setIsLoading(false);
    };

    fetchSong();
  }, [songSlug, slug]);

  // Handle audio playback when isPlaying changes
  useEffect(() => {
    if (audioRef.current && currentSongData?.audio) {
      audioRef.current.src = currentSongData.audio; // Set audio source
      if (isPlaying) {
        audioRef.current.play().catch(e => console.error("Error playing song audio:", e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, currentSongData]);

  // Ensure audio stops if component unmounts (e.g., user navigates away)
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  if (isLoading || !currentSongData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-200 to-red-300 text-white text-3xl font-bold">
        {isLoading ? "Loading song..." : "Oops! Song not found... heading back!"}
      </div>
    );
  }

  const togglePlayPause = () => {
    setIsPlaying(!isPlaying);
  };

  const stopSong = () => {
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0; // Rewind to start
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-yellow-300 to-orange-400 p-6 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Background Shapes */}
      <div className="absolute top-1/4 right-1/4 w-40 h-40 bg-pink-300 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob-slow animation-delay-500"></div>
      <div className="absolute bottom-1/4 left-1/4 w-52 h-52 bg-blue-300 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob-slow animation-delay-1500"></div>

      {/* Back to Songs Button */}
      <Link href={slug ? `/admin/${slug}/play/sing-along` : '/play/sing-along'} className="absolute top-6 left-6 text-6xl animate-bounce z-20" aria-label="Go back to songs">
        🎶
      </Link>

      <h1 className="text-6xl font-extrabold text-white mb-6 drop-shadow-lg animate-fadeInDown text-center px-4 z-10">
        {currentSongData.title}
      </h1>

      <div className="relative bg-white rounded-3xl shadow-2xl p-6 md:p-8 max-w-4xl w-full flex flex-col items-center justify-center min-h-[60vh] z-10">
        {/* Song Icon (Animated when playing) */}
        <div className={`text-9xl mb-6 animate-pop ${isPlaying ? 'animate-spin-fast' : ''}`}>
          {currentSongData.icon}
        </div>

        {/* Lyrics Display */}
        <div className="text-center mb-8 px-4 max-h-[30vh] overflow-y-auto custom-scrollbar">
          {currentSongData.lyrics && currentSongData.lyrics.length > 0 ? (
            currentSongData.lyrics.map((line: string, index: number) => (
              <p key={index} className="text-3xl md:text-4xl font-semibold text-gray-700 leading-relaxed mb-2 animate-fadeInUp delay-50ms" style={{ animationDelay: `${index * 50}ms` }}>
                {line}
              </p>
            ))
          ) : (
            <p className="text-3xl md:text-4xl font-semibold text-gray-500 leading-relaxed mb-2">
              No lyrics available for this song.
            </p>
          )}
        </div>

        {/* Playback Controls */}
        <div className="flex space-x-6 w-full justify-center">
          <button
            onClick={togglePlayPause}
            className="p-5 bg-purple-500 text-white rounded-full shadow-lg hover:bg-purple-600 transition-colors text-6xl transform active:scale-95"
            aria-label={isPlaying ? "Pause song" : "Play song"}
          >
            {isPlaying ? '⏸️' : '▶️'}
          </button>
          <button
            onClick={stopSong}
            className="p-5 bg-red-500 text-white rounded-full shadow-lg hover:bg-red-600 transition-colors text-6xl transform active:scale-95"
            aria-label="Stop song"
          >
            ⏹️
          </button>
        </div>

        {/* "Keep Singing" message */}
        {isPlaying && (
          <p className="mt-8 text-3xl font-bold text-green-700 animate-pulse">
            🎤 Keep Singing Along! 🎤
          </p>
        )}
      </div>

      {/* Hidden Audio Player */}
      <audio ref={audioRef} onEnded={() => setIsPlaying(false)}></audio>

      {/* Custom Tailwind CSS animations */}
      <style jsx>{`
        /* Include all necessary animations from previous pages or global CSS */
        @keyframes blob-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(20px, -30px) scale(1.1); }
          50% { transform: translate(0, 20px) scale(0.9); }
          75% { transform: translate(-20px, -10px) scale(1.05); }
        }
        .animate-blob-slow {
          animation: blob-slow 10s infinite ease-in-out;
        }

        @keyframes fadeInDown {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeInDown {
          animation: fadeInDown 0.6s ease-out forwards;
        }

        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeInUp {
          animation: fadeInUp 0.6s ease-out forwards;
        }

        @keyframes wiggle-small {
          0%, 100% { transform: rotate(-2deg); }
          50% { transform: rotate(2deg); }
        }
        .animate-wiggle-small {
          animation: wiggle-small 0.3s infinite alternate;
        }

        @keyframes pop {
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.5s ease-out;
        }

        @keyframes spin-fast {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-fast {
          animation: spin-fast 1s linear infinite; /* Faster spin for active song */
        }

        /* Custom Scrollbar for Lyrics */
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f0f0f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #ffb86c; /* Match orange theme */
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #ff9f4d;
        }
      `}</style>
    </div>
  );
}
