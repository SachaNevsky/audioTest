import { useState, useEffect, useMemo, useCallback } from 'react';
import { useAudioPlayback } from '../hooks/useAudioPlayback';
import { deleteRecording } from '../services/indexedDB';
import type { AudioRecording } from '../types/audio';

interface AudioAssemblyProps {
    recordings: AudioRecording[];
    onRecordingsChange: () => void;
}

export function AudioAssembly({ recordings, onRecordingsChange }: AudioAssemblyProps) {
    const [selectedRecordings, setSelectedRecordings] = useState<string[]>([]);
    const [assembledBlob, setAssembledBlob] = useState<Blob | null>(null);
    const [isAssembling, setIsAssembling] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');

    const { playbackState, currentTime, duration, play, pause, stop, seek } =
        useAudioPlayback(assembledBlob);

    const handleSelectRecording = (id: string) => {
        setSelectedRecordings((prev) => {
            if (prev.includes(id)) {
                return prev.filter((recordingId) => recordingId !== id);
            }
            if (prev.length < 3) {
                return [...prev, id];
            }
            return prev;
        });
    };

    const handleMoveUp = (index: number) => {
        if (index === 0) return;
        setSelectedRecordings((prev) => {
            const newOrder = [...prev];
            [newOrder[index - 1], newOrder[index]] = [newOrder[index], newOrder[index - 1]];
            return newOrder;
        });
    };

    const handleMoveDown = (index: number) => {
        if (index === selectedRecordings.length - 1) return;
        setSelectedRecordings((prev) => {
            const newOrder = [...prev];
            [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
            return newOrder;
        });
    };

    const handleRemove = (id: string) => {
        setSelectedRecordings((prev) => prev.filter((recordingId) => recordingId !== id));
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this recording?')) {
            return;
        }

        try {
            await deleteRecording(id);
            setSelectedRecordings((prev) => prev.filter((recordingId) => recordingId !== id));
            onRecordingsChange();
        } catch (err) {
            console.error('Failed to delete recording:', err);
            alert('Failed to delete recording. Please try again.');
        }
    };

    const handleStartEdit = (recording: AudioRecording) => {
        setEditingId(recording.id);
        setEditName(recording.name);
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setEditName('');
    };

    const handleSaveEdit = async (recording: AudioRecording) => {
        if (!editName.trim()) {
            alert('Name cannot be empty');
            return;
        }

        try {
            const updatedRecording = { ...recording, name: editName.trim() };
            const { saveRecording } = await import('../services/indexedDB');
            await saveRecording(updatedRecording);
            setEditingId(null);
            setEditName('');
            onRecordingsChange();
        } catch (err) {
            console.error('Failed to rename recording:', err);
            alert('Failed to rename recording. Please try again.');
        }
    };

    const assembleAudio = useCallback(async () => {
        if (selectedRecordings.length === 0) {
            setAssembledBlob(null);
            return;
        }

        setIsAssembling(true);
        stop();

        setAssembledBlob(null);

        try {
            const selectedBlobs = selectedRecordings
                .map((id) => recordings.find((r) => r.id === id))
                .filter((r): r is AudioRecording => r !== undefined);

            if (selectedBlobs.length === 0) {
                setIsAssembling(false);
                return;
            }

            // Use Web Audio API to properly concatenate audio
            const audioContext = new AudioContext();
            const audioBuffers: AudioBuffer[] = [];

            // Decode all audio blobs
            for (const recording of selectedBlobs) {
                const arrayBuffer = await recording.blob.arrayBuffer();
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                audioBuffers.push(audioBuffer);
            }

            // Calculate total length
            const totalLength = audioBuffers.reduce((sum, buffer) => sum + buffer.length, 0);
            const sampleRate = audioBuffers[0].sampleRate;
            const numberOfChannels = audioBuffers[0].numberOfChannels;

            // Create a new buffer to hold all audio
            const concatenatedBuffer = audioContext.createBuffer(
                numberOfChannels,
                totalLength,
                sampleRate
            );

            // Copy all audio data into the concatenated buffer
            let offset = 0;
            for (const buffer of audioBuffers) {
                for (let channel = 0; channel < numberOfChannels; channel++) {
                    const channelData = buffer.getChannelData(channel);
                    concatenatedBuffer.getChannelData(channel).set(channelData, offset);
                }
                offset += buffer.length;
            }

            // Convert buffer back to blob
            const offlineContext = new OfflineAudioContext(
                numberOfChannels,
                concatenatedBuffer.length,
                sampleRate
            );

            const source = offlineContext.createBufferSource();
            source.buffer = concatenatedBuffer;
            source.connect(offlineContext.destination);
            source.start();

            const renderedBuffer = await offlineContext.startRendering();

            // Convert to WAV format (more reliable for concatenation)
            const wavBlob = await audioBufferToWav(renderedBuffer);

            setAssembledBlob(wavBlob);
        } catch (err) {
            console.error('Failed to assemble audio:', err);
            alert('Failed to assemble audio. The recordings may have incompatible formats.');
        } finally {
            setIsAssembling(false);
        }
    }, [selectedRecordings, recordings, stop]);

    useEffect(() => {
        assembleAudio();
    }, [assembleAudio]);

    const formatTime = (seconds: number): string => {
        if (!isFinite(seconds)) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const selectedRecordingObjects = useMemo(
        () =>
            selectedRecordings
                .map((id) => recordings.find((r) => r.id === id))
                .filter((r): r is AudioRecording => r !== undefined),
        [selectedRecordings, recordings]
    );

    return (
        <section
            aria-labelledby="assembly-heading"
            style={{
                border: '1px solid #ccc',
                padding: '1rem',
            }}
        >
            <h2 id="assembly-heading" style={{ marginTop: 0 }}>
                Audio Assembly
            </h2>

            <div style={{ marginBottom: '2rem' }}>
                <h3>Available Recordings</h3>
                {recordings.length === 0 ? (
                    <p>No recordings available. Record some audio above to get started.</p>
                ) : (
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {recordings.map((recording) => {
                            const isSelected = selectedRecordings.includes(recording.id);
                            const canSelect = !isSelected && selectedRecordings.length < 3;
                            const isEditing = editingId === recording.id;

                            return (
                                <li
                                    key={recording.id}
                                    style={{
                                        marginBottom: '0.5rem',
                                        padding: '0.5rem',
                                        border: '1px solid #ddd',
                                        backgroundColor: isSelected ? '#e8f4f8' : 'transparent',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => handleSelectRecording(recording.id)}
                                                disabled={!canSelect && !isSelected}
                                                aria-label={`Select ${recording.name}`}
                                            />
                                            {isEditing ? (
                                                <input
                                                    type="text"
                                                    value={editName}
                                                    onChange={(e) => setEditName(e.target.value)}
                                                    style={{ marginLeft: '0.5rem', flex: 1, padding: '0.25rem' }}
                                                    aria-label="Edit recording name"
                                                />
                                            ) : (
                                                <span style={{ marginLeft: '0.5rem' }}>
                                                    {recording.name} ({formatTime(recording.duration)})
                                                </span>
                                            )}
                                        </label>
                                        {isEditing ? (
                                            <>
                                                <button
                                                    onClick={() => handleSaveEdit(recording)}
                                                    style={{ padding: '0.25rem 0.5rem' }}
                                                    aria-label="Save name"
                                                >
                                                    Save
                                                </button>
                                                <button
                                                    onClick={handleCancelEdit}
                                                    style={{ padding: '0.25rem 0.5rem' }}
                                                    aria-label="Cancel editing"
                                                >
                                                    Cancel
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button
                                                    onClick={() => handleStartEdit(recording)}
                                                    style={{ padding: '0.25rem 0.5rem' }}
                                                    aria-label={`Rename ${recording.name}`}
                                                >
                                                    Rename
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(recording.id)}
                                                    style={{ padding: '0.25rem 0.5rem' }}
                                                    aria-label={`Delete ${recording.name}`}
                                                >
                                                    Delete
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <p aria-live="polite">
                    Selected: {selectedRecordings.length} / 3
                </p>
            </div>

            {selectedRecordingObjects.length > 0 && (
                <>
                    <div style={{ marginBottom: '2rem' }}>
                        <h3>Assembly Order</h3>
                        {isAssembling && <p>Assembling audio...</p>}
                        <ol style={{ padding: 0, listStyle: 'none' }}>
                            {selectedRecordingObjects.map((recording, index) => (
                                <li
                                    key={recording.id}
                                    style={{
                                        marginBottom: '0.5rem',
                                        padding: '0.5rem',
                                        border: '1px solid #ddd',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                    }}
                                >
                                    <span style={{ fontWeight: 'bold' }}>{index + 1}.</span>
                                    <span style={{ flex: 1 }}>{recording.name}</span>
                                    <button
                                        onClick={() => handleMoveUp(index)}
                                        disabled={index === 0}
                                        aria-label={`Move ${recording.name} up`}
                                        style={{ padding: '0.25rem 0.5rem' }}
                                    >
                                        ↑
                                    </button>
                                    <button
                                        onClick={() => handleMoveDown(index)}
                                        disabled={index === selectedRecordingObjects.length - 1}
                                        aria-label={`Move ${recording.name} down`}
                                        style={{ padding: '0.25rem 0.5rem' }}
                                    >
                                        ↓
                                    </button>
                                    <button
                                        onClick={() => handleRemove(recording.id)}
                                        aria-label={`Remove ${recording.name}`}
                                        style={{ padding: '0.25rem 0.5rem' }}
                                    >
                                        Remove
                                    </button>
                                </li>
                            ))}
                        </ol>
                    </div>

                    {!isAssembling && assembledBlob && (
                        <div>
                            <h3>Playback Controls</h3>
                            <div style={{ marginBottom: '1rem' }}>
                                {playbackState === 'idle' || playbackState === 'paused' ? (
                                    <button
                                        onClick={play}
                                        style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                                        aria-label="Play assembled audio"
                                    >
                                        Play
                                    </button>
                                ) : (
                                    <button
                                        onClick={pause}
                                        style={{ padding: '0.5rem 1rem', marginRight: '0.5rem' }}
                                        aria-label="Pause playback"
                                    >
                                        Pause
                                    </button>
                                )}
                                <button
                                    onClick={stop}
                                    style={{ padding: '0.5rem 1rem' }}
                                    aria-label="Stop playback"
                                >
                                    Stop
                                </button>
                            </div>

                            <div>
                                <div style={{ marginBottom: '0.5rem' }}>
                                    <span aria-live="polite">
                                        {formatTime(currentTime)} / {formatTime(duration)}
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max={duration || 0}
                                    value={currentTime}
                                    onChange={(e) => seek(Number(e.target.value))}
                                    style={{ width: '100%' }}
                                    aria-label="Seek audio position"
                                    aria-valuemin={0}
                                    aria-valuemax={duration}
                                    aria-valuenow={currentTime}
                                    aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
                                />
                            </div>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}

// Helper function to convert AudioBuffer to WAV
async function audioBufferToWav(buffer: AudioBuffer): Promise<Blob> {
    const numberOfChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1; // PCM
    const bitDepth = 16;

    const bytesPerSample = bitDepth / 8;
    const blockAlign = numberOfChannels * bytesPerSample;

    const data = new Float32Array(buffer.length * numberOfChannels);
    for (let channel = 0; channel < numberOfChannels; channel++) {
        const channelData = buffer.getChannelData(channel);
        for (let i = 0; i < buffer.length; i++) {
            data[i * numberOfChannels + channel] = channelData[i];
        }
    }

    const dataLength = data.length * bytesPerSample;
    const bufferLength = 44 + dataLength;
    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);

    // Write WAV header
    const writeString = (offset: number, string: string) => {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, bufferLength - 8, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numberOfChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(36, 'data');
    view.setUint32(40, dataLength, true);

    // Write audio data
    let offset = 44;
    for (let i = 0; i < data.length; i++) {
        const sample = Math.max(-1, Math.min(1, data[i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
    }

    return new Blob([arrayBuffer], { type: 'audio/wav' });
}