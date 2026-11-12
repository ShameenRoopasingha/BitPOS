import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/renderer/components/ui/button';
import { X, Delete, Check } from 'lucide-react';

interface MobileNumpadProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (value: number) => void;
    initialValue?: number;
    title?: string;
    allowDecimals?: boolean;
}

export const MobileNumpad: React.FC<MobileNumpadProps> = ({
    isOpen,
    onClose,
    onSubmit,
    initialValue = 0,
    title = 'Enter Amount',
    allowDecimals = false
}) => {
    const [value, setValue] = useState(initialValue === 0 ? '' : initialValue.toString());

    const handlePress = (key: string) => {
        if (key === 'clear') {
            setValue('');
        } else if (key === 'delete') {
            setValue(prev => prev.slice(0, -1));
        } else if (key === '.') {
            if (allowDecimals && !value.includes('.')) {
                setValue(prev => (prev === '' ? '0.' : prev + '.'));
            }
        } else {
            setValue(prev => {
                if (prev === '0') return key;
                // Prevent insanely long inputs
                if (prev.length > 8) return prev;
                return prev + key;
            });
        }
    };

    const handleSubmit = () => {
        const num = parseFloat(value);
        if (!isNaN(num)) {
            onSubmit(num);
        }
        onClose();
    };

    // Reset when opening
    React.useEffect(() => {
        if (isOpen) {
            setValue(initialValue === 0 ? '' : initialValue.toString());
        }
    }, [isOpen, initialValue]);

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[150] bg-background/80 backdrop-blur-sm"
                        onClick={onClose}
                    />
                    <motion.div
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                        className="fixed bottom-0 left-0 right-0 z-[200] bg-card border-t border-border shadow-[0_-10px_40px_rgba(0,0,0,0.1)] rounded-t-3xl overflow-hidden"
                    >
                        <div className="p-4 flex flex-col gap-4">
                            <div className="flex justify-between items-center mb-2">
                                <h3 className="font-semibold text-lg">{title}</h3>
                                <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full">
                                    <X className="w-5 h-5" />
                                </Button>
                            </div>

                            {/* Display */}
                            <div className="bg-background rounded-2xl p-4 text-right border border-border/50">
                                <span className="text-4xl font-bold tracking-tight">
                                    {value || '0'}
                                </span>
                            </div>

                            {/* Keypad */}
                            <div className="grid grid-cols-3 gap-2">
                                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(num => (
                                    <Button
                                        key={num}
                                        variant="secondary"
                                        className="h-14 text-xl font-medium rounded-xl bg-muted/50 hover:bg-muted"
                                        onClick={() => handlePress(num)}
                                    >
                                        {num}
                                    </Button>
                                ))}
                                
                                <Button
                                    variant="secondary"
                                    className="h-14 text-xl font-medium rounded-xl bg-muted/50 hover:bg-muted text-destructive"
                                    onClick={() => handlePress('clear')}
                                >
                                    C
                                </Button>
                                
                                <Button
                                    variant="secondary"
                                    className="h-14 text-xl font-medium rounded-xl bg-muted/50 hover:bg-muted"
                                    onClick={() => handlePress('0')}
                                >
                                    0
                                </Button>

                                {allowDecimals ? (
                                    <Button
                                        variant="secondary"
                                        className="h-14 text-xl font-medium rounded-xl bg-muted/50 hover:bg-muted"
                                        onClick={() => handlePress('.')}
                                    >
                                        .
                                    </Button>
                                ) : (
                                    <Button
                                        variant="secondary"
                                        className="h-14 text-xl font-medium rounded-xl bg-muted/50 hover:bg-muted"
                                        onClick={() => handlePress('delete')}
                                    >
                                        <Delete className="w-5 h-5" />
                                    </Button>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-2">
                                {allowDecimals && (
                                    <Button
                                        variant="outline"
                                        className="h-14 text-lg rounded-xl"
                                        onClick={() => handlePress('delete')}
                                    >
                                        <Delete className="w-5 h-5 mr-2" />
                                        Delete
                                    </Button>
                                )}
                                <Button
                                    className={`h-14 text-lg rounded-xl ${allowDecimals ? 'col-span-1' : 'col-span-2'}`}
                                    onClick={handleSubmit}
                                >
                                    <Check className="w-5 h-5 mr-2" />
                                    Apply
                                </Button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
