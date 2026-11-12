import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode';
import { Button } from '@/renderer/components/ui/button';
import { X, Camera } from 'lucide-react';
import { cn } from '@/renderer/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface BarcodeScannerProps {
    isOpen: boolean;
    onClose: () => void;
    onScan: (decodedText: string) => void;
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ isOpen, onClose, onScan }) => {
    const scannerRef = useRef<Html5QrcodeScanner | null>(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!isOpen) {
            if (scannerRef.current) {
                scannerRef.current.clear().catch(console.error);
                scannerRef.current = null;
            }
            return;
        }

        // Initialize scanner when modal opens
        const scannerId = 'reader';
        const config = {
            fps: 10,
            qrbox: { width: 250, height: 150 },
            aspectRatio: 1.0,
            supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA]
        };

        const onScanSuccess = (decodedText: string) => {
            // Provide feedback (beep or vibration)
            if (navigator.vibrate) {
                navigator.vibrate(100);
            }
            onScan(decodedText);
            onClose();
        };

        const onScanError = (errorMessage: string) => {
            // Ignore ongoing scan errors which happen normally until a code is found
        };

        // Delay slighty to ensure DOM element is ready
        setTimeout(() => {
            if (!scannerRef.current && document.getElementById(scannerId)) {
                scannerRef.current = new Html5QrcodeScanner(scannerId, config, false);
                scannerRef.current.render(onScanSuccess, onScanError);
            }
        }, 300);

        return () => {
            if (scannerRef.current) {
                scannerRef.current.clear().catch(console.error);
                scannerRef.current = null;
            }
        };
    }, [isOpen, onScan, onClose]);

    if (!mounted) return null;

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0, y: 100 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 100 }}
                    transition={{ type: "spring", damping: 25, stiffness: 200 }}
                    className="fixed inset-0 z-[200] bg-background/95 backdrop-blur-xl flex flex-col sm:p-4"
                >
                    <div className="flex-1 flex flex-col h-full bg-card rounded-none sm:rounded-2xl border-0 sm:border border-border overflow-hidden shadow-2xl relative">
                        {/* Header */}
                        <div className="h-16 flex items-center justify-between px-6 border-b border-border bg-background/50 z-10">
                            <div className="flex items-center gap-2">
                                <Camera className="w-5 h-5 text-primary" />
                                <h3 className="font-semibold">Scan Barcode</h3>
                            </div>
                            <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-10 w-10">
                                <X className="w-5 h-5" />
                            </Button>
                        </div>
                        
                        {/* Scanner Viewport */}
                        <div className="flex-1 flex flex-col bg-black relative">
                            <div id="reader" className="w-full h-full flex-1 [&_video]:object-cover" />
                            
                            {/* Overlay instructional text */}
                            <div className="absolute inset-x-0 bottom-12 flex justify-center pointer-events-none">
                                <div className="bg-background/80 backdrop-blur-md px-6 py-2 rounded-full border border-white/10 shadow-lg">
                                    <p className="text-sm font-medium">Position barcode inside the frame</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
