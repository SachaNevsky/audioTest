import { useState, useEffect, useCallback } from 'react';
import { AudioRecorder } from '../components/AudioRecorder';
import { AudioAssembly } from '../components/AudioAssembly';
import { getAllRecordings, initDB } from '../services/indexedDB';
import type { AudioRecording } from '../types/audio';

export function meta() {
	return [
		{ title: 'Audio Test' },
		{ name: 'description', content: 'Record and play audio' },
		{ tagName: "link", rel: "icon", href: "/favicon.ico" }
	];
}

interface StorageInfo {
	usage: number;
	quota: number;
	usageMB: string;
	quotaMB: string;
	percentUsed: string;
}

export default function Home() {
	const [recordings, setRecordings] = useState<AudioRecording[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);

	const getStorageInfo = async (): Promise<StorageInfo | null> => {
		if ('storage' in navigator && 'estimate' in navigator.storage) {
			try {
				const estimate = await navigator.storage.estimate();

				const usage = estimate.usage || 0;
				const quota = estimate.quota || 0;

				const usageMB = (usage / (1024 * 1024)).toFixed(2);
				const quotaMB = (quota / (1024 * 1024)).toFixed(2);
				const percentUsed = quota > 0 ? ((usage / quota) * 100).toFixed(2) : '0';

				return {
					usage,
					quota,
					usageMB,
					quotaMB,
					percentUsed
				};
			} catch (err) {
				console.error('Error getting storage estimate:', err);
				return null;
			}
		} else {
			console.warn('StorageManager API not supported');
			return null;
		}
	};

	const updateStorageInfo = useCallback(async () => {
		const info = await getStorageInfo();
		setStorageInfo(info);
	}, []);

	const loadRecordings = useCallback(async () => {
		try {
			await initDB();
			const allRecordings = await getAllRecordings();
			setRecordings(allRecordings);
			await updateStorageInfo();
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : 'Failed to load recordings';
			setError(errorMessage);
		} finally {
			setIsLoading(false);
		}
	}, [updateStorageInfo]);

	useEffect(() => {
		loadRecordings();
	}, [loadRecordings]);

	const handleSaveRecording = (recording: AudioRecording) => {
		setRecordings((prev) => [...prev, recording]);
		updateStorageInfo();
	};

	const handleRecordingsChange = () => {
		loadRecordings();
	};

	if (isLoading) {
		return (
			<div style={{ padding: '2rem' }}>
				<p>Loading...</p>
			</div>
		);
	}

	if (error) {
		return (
			<div style={{ padding: '2rem' }} role="alert">
				<p>Error: {error}</p>
			</div>
		);
	}

	return (
		<div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
			<div style={{
				display: 'flex',
				justifyContent: 'space-between',
				alignItems: 'center',
				marginBottom: '1rem'
			}}>
				<h1>Audio Recorder and Player</h1>
				{storageInfo && (
					<div style={{
						fontSize: '0.75rem',
						padding: '0.25rem 0.5rem',
						backgroundColor: '#f5f5f5',
						borderRadius: '4px',
						border: '1px solid #ddd',
						textAlign: 'right'
					}}>
						<div style={{ marginBottom: '2px' }}>
							{storageInfo.usageMB} MB / {storageInfo.quotaMB} MB
						</div>
						<div style={{
							width: '100%',
							height: '4px',
							backgroundColor: '#e0e0e0',
							borderRadius: '2px',
							overflow: 'hidden'
						}}>
							<div style={{
								width: `${storageInfo.percentUsed}%`,
								height: '100%',
								backgroundColor: parseFloat(storageInfo.percentUsed) > 80 ? '#ff4444' :
									parseFloat(storageInfo.percentUsed) > 60 ? '#ffaa00' : '#4CAF50',
							}} />
						</div>
					</div>
				)}
			</div>
			<AudioRecorder onSave={handleSaveRecording} />
			<AudioAssembly recordings={recordings} onRecordingsChange={handleRecordingsChange} />
		</div>
	);
}