import { useState, useRef, useEffect, useCallback } from 'react';
import type { PlaybackState } from '../types/audio';

interface UseAudioPlaybackReturn {
    playbackState: PlaybackState;
    currentTime: number;
    duration: number;
    play: () => void;
    pause: () => void;
    stop: () => void;
    seek: (time: number) => void;
}

export function useAudioPlayback(audioBlob: Blob | null): UseAudioPlaybackReturn {
    const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);

    const audioRef = useRef<HTMLAudioElement | null>(null);
    const blobUrlRef = useRef<string | null>(null);

    useEffect(() => {
        // Cleanup previous audio and blob URL
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }

        if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = null;
        }

        if (!audioBlob) {
            setPlaybackState('idle');
            setCurrentTime(0);
            setDuration(0);
            return;
        }

        // Create blob URL and audio element synchronously
        const blobUrl = URL.createObjectURL(audioBlob);
        blobUrlRef.current = blobUrl;

        const audio = new Audio();
        audioRef.current = audio;

        audio.addEventListener('loadedmetadata', () => {
            if (isFinite(audio.duration)) {
                setDuration(audio.duration);
            }
        });

        audio.addEventListener('durationchange', () => {
            if (isFinite(audio.duration)) {
                setDuration(audio.duration);
            }
        });

        audio.addEventListener('timeupdate', () => {
            setCurrentTime(audio.currentTime);
        });

        audio.addEventListener('ended', () => {
            setPlaybackState('idle');
            setCurrentTime(0);
        });

        audio.addEventListener('pause', () => {
            if (audio.currentTime < audio.duration) {
                setPlaybackState('paused');
            }
        });

        audio.addEventListener('play', () => {
            setPlaybackState('playing');
        });

        // Set the src after all event listeners are attached
        audio.src = blobUrl;

        return () => {
            audio.pause();
            audio.src = '';
            if (blobUrlRef.current) {
                URL.revokeObjectURL(blobUrlRef.current);
                blobUrlRef.current = null;
            }
        };
    }, [audioBlob]);

    const play = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.play().catch((err) => {
                console.error('Playback error:', err);
            });
        }
    }, []);

    const pause = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.pause();
        }
    }, []);

    const stop = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            setPlaybackState('idle');
            setCurrentTime(0);
        }
    }, []);

    const seek = useCallback((time: number) => {
        if (audioRef.current && isFinite(time)) {
            audioRef.current.currentTime = time;
            setCurrentTime(time);
        }
    }, []);

    return {
        playbackState,
        currentTime,
        duration,
        play,
        pause,
        stop,
        seek,
    };
}