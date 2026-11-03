// app/admin/[slug]/play/sing-along/[songId]/page.tsx
"use client";

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  formatTimeShort,
  getYouTubeEmbedUrl,
  isVideoSource,
  TimedLyric,
} from '@/lib/school/lyricsUtils';
import StudentVoiceRecorder from '@/components/school/StudentVoiceRecorder';
import { addEarnedStars } from '@/lib/school/rewardStore';
import ReadAloudButton from '@/components/school/ReadAloudButton';
import PupilCertificateModal, { CertificateData } from '@/components/school/PupilCertificateModal';

// --- Sample Data (Used if API returns no data) ---
const sampleSongsData: Record<
  string,
  {
    title: string;
    icon: string;
    audio: string;
    videoUrl?: string | null;
    lyrics: string[];
    timedLyrics: TimedLyric[];
  }
> = {
  'twinkle-twinkle': {
    title: 'Twinkle, Twinkle Little Star',
    icon: '🌟',
    audio: '/audio/twinkle.mp3',
    lyrics: [
      "Twinkle, twinkle, little star,",
      "How I wonder what you are.",
      "Up above the world so high,",
      "Like a diamond in the sky.",
      "Twinkle, twinkle, little star,",
      "How I wonder what you are.",
    ],
    timedLyrics: [
      { time: 0, text: "Twinkle, twinkle, little star," },
      { time: 4.5, text: "How I wonder what you are." },
      { time: 9.0, text: "Up above the world so high," },
      { time: 13.5, text: "Like a diamond in the sky." },
      { time: 18.0, text: "Twinkle, twinkle, little star," },
      { time: 22.5, text: "How I wonder what you are." },
    ],
  },
  'wheels-on-the-bus': {
    title: 'Wheels on the Bus',
    icon: '🚌',
    audio: '/audio/wheels.mp3',
    lyrics: [
      "The wheels on the bus go round and round,",
      "Round and round, round and round.",
      "The wheels on the bus go round and round,",
      "All through the town.",
    ],
    timedLyrics: [
      { time: 0, text: "The wheels on the bus go round and round," },
      { time: 3.5, text: "Round and round, round and round." },
      { time: 7.0, text: "The wheels on the bus go round and round," },
      { time: 10.5, text: "All through the town." },
    ],
  },
  'old-macdonald': {
    title: 'Old MacDonald Had a Farm',
    icon: '🐷',
    audio: '/audio/macdonald.mp3',
    lyrics: [
      "Old MacDonald had a farm, E-I-E-I-O!",
      "And on his farm he had a cow, E-I-E-I-O!",
      "With a moo-moo here and a moo-moo there,",
      "Here a moo, there a moo, everywhere a moo-moo.",
      "Old MacDonald had a farm, E-I-E-I-O!",
    ],
    timedLyrics: [
      { time: 0, text: "Old MacDonald had a farm, E-I-E-I-O!" },
      { time: 4.0, text: "And on his farm he had a cow, E-I-E-I-O!" },
      { time: 8.0, text: "With a moo-moo here and a moo-moo there," },
      { time: 11.5, text: "Here a moo, there a moo, everywhere a moo-moo." },
      { time: 15.0, text: "Old MacDonald had a farm, E-I-E-I-O!" },
    ],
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

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeLyricIndex, setActiveLyricIndex] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);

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
            const rawContent = matched.content || {};
            const rawAudio = rawContent.audioUrl || matched.mediaAsset?.url || null;
            const rawVideo = rawContent.videoUrl || (isVideoSource(rawAudio, rawContent.mediaType) ? rawAudio : null);
            const timedLyrics: TimedLyric[] = Array.isArray(rawContent.timedLyrics) ? rawContent.timedLyrics : [];
            const lyrics: string[] = Array.isArray(rawContent.lyrics) && rawContent.lyrics.length > 0
              ? rawContent.lyrics
              : timedLyrics.map((t) => t.text);

            setCurrentSongData({
              title: matched.title,
              icon: matched.activityType?.icon || '🎵',
              audio: rawAudio,
              videoUrl: rawVideo,
              lyrics: lyrics.length > 0 ? lyrics : [matched.description || 'Sing along with the music!'],
              timedLyrics,
              mediaType: rawContent.mediaType || (rawVideo ? 'video' : 'audio'),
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

  // Handle active lyric tracking based on currentTime
  useEffect(() => {
    if (!currentSongData?.timedLyrics || currentSongData.timedLyrics.length === 0) {
      return;
    }
    const timed: TimedLyric[] = currentSongData.timedLyrics;
    let foundIndex = 0;
    for (let i = 0; i < timed.length; i++) {
      if (currentTime >= timed[i].time) {
        foundIndex = i;
      } else {
        break;
      }
    }
    setActiveLyricIndex(foundIndex);

    // Auto-scroll active line into view smoothly
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [currentTime, currentSongData]);

  // Clean-up media on unmount
  useEffect(() => {
    // Certificate opener
  return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
    };
  }, []);

  const handleTimeUpdate = (time: number) => {
    setCurrentTime(time);
  };

  const handleLoadedMetadata = (dur: number) => {
    setDuration(dur);
  };

  const handleSongCompleted = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    addEarnedStars(slug, 2);
    fetch('/api/admin/activity-attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companySlug: slug,
        activityId: songSlug,
        isCompleted: true,
        data: {
          songTitle: currentSongData?.title,
          starsEarned: 2,
          completedAt: new Date().toISOString(),
        },
      }),
    }).catch(() => {});
  };

  const togglePlayPause = () => {
    const nextPlay = !isPlaying;
    setIsPlaying(nextPlay);

    if (videoRef.current) {
      if (nextPlay) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
    } else if (audioRef.current) {
      if (nextPlay) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    }
  };

  const stopSong = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveLyricIndex(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  };

  const seekTo = (seconds: number) => {
    setCurrentTime(seconds);
    if (videoRef.current) {
      videoRef.current.currentTime = seconds;
      if (!isPlaying) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    } else if (audioRef.current) {
      audioRef.current.currentTime = seconds;
      if (!isPlaying) {
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    }
  };

  if (isLoading || !currentSongData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-yellow-300 to-orange-400 text-white text-3xl font-black">
        {isLoading ? "Loading song..." : "Oops! Song not found... heading back!"}
      </div>
    );
  }

  const youtubeEmbedUrl = getYouTubeEmbedUrl(currentSongData.videoUrl || currentSongData.audio);
  const hasTimedLyrics = Array.isArray(currentSongData.timedLyrics) && currentSongData.timedLyrics.length > 0;
  const isDirectVideo = currentSongData.videoUrl && !youtubeEmbedUrl;

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-300 via-orange-300 to-rose-300 p-4 sm:p-6 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Playful Floating Bubbles */}
      <div className="absolute top-10 left-10 w-44 h-44 bg-yellow-200 rounded-full mix-blend-overlay filter blur-xl opacity-60 animate-blob-slow"></div>
      <div className="absolute bottom-10 right-10 w-52 h-52 bg-pink-200 rounded-full mix-blend-overlay filter blur-xl opacity-60 animate-blob-slow animation-delay-1000"></div>

      {/* Back to Songs Hub */}
      <Link
        href={slug ? `/admin/${slug}/play/sing-along` : '/play/sing-along'}
        className="absolute top-6 left-6 text-5xl sm:text-6xl animate-bounce z-20"
        aria-label="Go back to songs"
      >
        🎶
      </Link>

      {/* Song Title Banner */}
      <div className="text-center z-10 mb-4 max-w-3xl px-4">
        <h1 className="text-4xl sm:text-6xl font-black text-white drop-shadow-md">
          {currentSongData.title}
        </h1>
        <div className="flex items-center justify-center gap-2 mt-2">
          {currentSongData.videoUrl && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-600/90 text-white shadow-sm">
              🎬 Video Sing-Along
            </span>
          )}
          {hasTimedLyrics && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-600/90 text-white shadow-sm">
              ✨ Synchronized Karaoke
            </span>
          )}
        </div>
      </div>

      {/* Main Sing-Along Container */}
      <div className="relative bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-3xl shadow-2xl p-6 sm:p-8 max-w-4xl w-full flex flex-col items-center z-10 border-4 border-white/60">
        {/* VIDEO PLAYER (If YouTube or MP4 Video provided) */}
        {youtubeEmbedUrl ? (
          <div className="w-full aspect-video rounded-2xl overflow-hidden shadow-xl mb-6 border-2 border-indigo-200">
            <iframe
              src={youtubeEmbedUrl}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : isDirectVideo ? (
          <div className="w-full aspect-video rounded-2xl overflow-hidden shadow-xl mb-6 bg-black border-2 border-indigo-200">
            <video
              ref={videoRef}
              src={currentSongData.videoUrl}
              controls
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={handleSongCompleted}
              onTimeUpdate={(e) => handleTimeUpdate(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget.duration)}
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          /* Animated Audio Icon when audio-only */
          <div className={`text-8xl sm:text-9xl mb-4 select-none ${isPlaying ? 'animate-bounce-subtle' : ''}`}>
            {currentSongData.icon}
          </div>
        )}

        {/* TIME & PROGRESS BAR (For Audio or Direct Video) */}
        {!youtubeEmbedUrl && duration > 0 && (
          <div className="w-full max-w-md flex items-center gap-3 mb-4 text-xs font-bold text-slate-500">
            <span>{formatTimeShort(currentTime)}</span>
            <input
              type="range"
              min="0"
              max={duration || 100}
              step="0.1"
              value={currentTime}
              onChange={(e) => seekTo(parseFloat(e.target.value))}
              className="flex-grow h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
            <span>{formatTimeShort(duration)}</span>
          </div>
        )}

        {/* KARAOKE / LYRICS DISPLAY */}
        <div
          ref={lyricsContainerRef}
          className="w-full max-h-[35vh] overflow-y-auto px-4 py-3 rounded-2xl bg-amber-50/70 dark:bg-slate-800/60 border border-amber-200/60 dark:border-slate-700 custom-scrollbar text-center space-y-3 mb-6"
        >
          {hasTimedLyrics ? (
            currentSongData.timedLyrics.map((item: TimedLyric, index: number) => {
              const isActive = isPlaying && index === activeLyricIndex;
              const isPast = isPlaying && index < activeLyricIndex;

              return (
                <div
                  key={index}
                  ref={isActive ? activeLineRef : null}
                  onClick={() => seekTo(item.time)}
                  className={`cursor-pointer transition-all duration-300 py-2 px-4 rounded-2xl select-none ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-amber-950 font-black text-2xl sm:text-4xl shadow-lg scale-105'
                      : isPast
                      ? 'text-slate-400 dark:text-slate-500 text-lg sm:text-2xl font-medium opacity-60'
                      : 'text-slate-700 dark:text-slate-200 text-lg sm:text-2xl font-semibold hover:text-orange-600'
                  }`}
                  title={`Jump to ${formatTimeShort(item.time)}`}
                >
                  {isActive && <span className="mr-2">🎤</span>}
                  {item.text}
                  {isActive && <span className="ml-2">🌟</span>}
                </div>
              );
            })
          ) : currentSongData.lyrics && currentSongData.lyrics.length > 0 ? (
            currentSongData.lyrics.map((line: string, index: number) => (
              <p
                key={index}
                className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-slate-100 py-1"
              >
                {line}
              </p>
            ))
          ) : (
            <p className="text-xl text-slate-400 font-semibold">No lyrics available for this song.</p>
          )}
        </div>

        {/* PLAYBACK CONTROLS (For native Audio & Direct Video) */}
        {!youtubeEmbedUrl && (
          <div className="flex items-center gap-6">
            <button
              onClick={togglePlayPause}
              className="p-5 bg-gradient-to-br from-amber-500 to-orange-600 text-white rounded-full shadow-xl hover:from-amber-600 hover:to-orange-700 transition transform active:scale-95 text-4xl"
              aria-label={isPlaying ? 'Pause song' : 'Play song'}
            >
              {isPlaying ? '⏸️' : '▶️'}
            </button>
            <button
              onClick={stopSong}
              className="p-4 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-full shadow-md hover:bg-slate-300 transition transform active:scale-95 text-2xl"
              aria-label="Stop song"
              title="Stop & Restart"
            >
              ⏹️
            </button>
          </div>
        )}

        {/* Student Voice Recorder */}
        <div className="w-full mt-6 pt-4 border-t border-amber-200/60">
          <StudentVoiceRecorder
            activityId={songSlug}
            activityTitle={`Sing-Along: ${currentSongData.title}`}
            onRecordingComplete={() => addEarnedStars(slug, 2)}
          />
        </div>

        {/* Sing Prompt Banner */}
        <p className="mt-4 text-xl sm:text-2xl font-black text-orange-700 dark:text-orange-300 animate-pulse">
          {isPlaying ? '🎤 Keep Singing Along! 🎶' : 'Tap ▶️ to start the music and sing together! ✨'}
        </p>
      </div>

      {/* Hidden Audio Player for audio tracks */}
      {currentSongData.audio && !currentSongData.videoUrl && (
        <audio
          ref={audioRef}
          src={currentSongData.audio}
          onTimeUpdate={(e) => handleTimeUpdate(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget.duration)}
          onEnded={handleSongCompleted}
          className="hidden"
        />
      )}

      {/* Animation helpers */}
      <style jsx>{`
        @keyframes blob-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(25px, -20px) scale(1.08); }
        }
        .animate-blob-slow {
          animation: blob-slow 10s infinite ease-in-out;
        }
        @keyframes bounce-subtle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        .animate-bounce-subtle {
          animation: bounce-subtle 1.8s infinite ease-in-out;
        }
      `}</style>
    </div>
  );
}
