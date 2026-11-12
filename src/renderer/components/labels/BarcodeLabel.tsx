// Barcode/QR Code Label Component with react-to-print support
import React, { useRef, useEffect } from 'react'
import JsBarcode from 'jsbarcode'
import { QRCodeSVG } from 'qrcode.react'
import { useAppSelector } from '@/renderer/store/hooks'

interface BarcodeLabelProps {
    sku: string
    productName: string
    showPrice?: boolean
    price?: number
    currencySymbol?: string
}

// Single label component (used for each label in the print sheet)
export function BarcodeLabel({
    sku,
    productName,
    showPrice = false,
    price,
    currencySymbol = '$',
}: BarcodeLabelProps) {
    const barcodeRef = useRef<SVGSVGElement>(null)
    const { labelType } = useAppSelector((state) => state.settings)

    useEffect(() => {
        if (labelType === 'barcode' && barcodeRef.current) {
            try {
                JsBarcode(barcodeRef.current, sku, {
                    format: 'CODE128',
                    width: 1,
                    height: 25,
                    displayValue: false,
                    margin: 0,
                })
            } catch (e) {
                console.error('Barcode generation error:', e)
            }
        }
    }, [sku, labelType])

    return (
        <div className="label-item" style={{
            width: '50mm',
            height: '30mm',
            padding: '2mm',
            border: '1px dashed #ccc',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pageBreakInside: 'avoid',
            boxSizing: 'border-box',
            backgroundColor: 'white',
        }}>
            <div style={{
                fontSize: '9px',
                fontWeight: 'bold',
                textAlign: 'center',
                marginBottom: '2px',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
            }}>
                {productName}
            </div>

            {labelType === 'barcode' ? (
                <svg ref={barcodeRef} style={{ maxWidth: '45mm' }} />
            ) : (
                <QRCodeSVG value={sku} size={50} />
            )}

            <div style={{
                fontSize: '8px',
                color: '#666',
                marginTop: '2px',
            }}>
                {sku}
            </div>

            {showPrice && price !== undefined && (
                <div style={{
                    fontSize: '10px',
                    fontWeight: 'bold',
                }}>
                    {currencySymbol}{price.toFixed(2)}
                </div>
            )}
        </div>
    )
}

// Printable label sheet - generates N copies of labels
interface LabelPrintSheetProps {
    sku: string
    productName: string
    quantity: number
    showPrice?: boolean
    price?: number
    currencySymbol?: string
}

export const LabelPrintSheet = React.forwardRef<HTMLDivElement, LabelPrintSheetProps>(
    ({ sku, productName, quantity, showPrice = false, price, currencySymbol = '$' }, ref) => {
        const { labelType } = useAppSelector((state) => state.settings)

        // Create array of labels based on quantity
        const labels = Array.from({ length: quantity }, (_, index) => index)

        return (
            <div
                ref={ref}
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '2mm',
                    padding: '5mm',
                    backgroundColor: 'white',
                }}
            >
                {labels.map((_, index) => (
                    <SinglePrintLabel
                        key={index}
                        sku={sku}
                        productName={productName}
                        labelType={labelType}
                        showPrice={showPrice}
                        price={price}
                        currencySymbol={currencySymbol}
                    />
                ))}
            </div>
        )
    }
)

LabelPrintSheet.displayName = 'LabelPrintSheet'

// Single print label (doesn't use Redux - receives labelType as prop)
interface SinglePrintLabelProps {
    sku: string
    productName: string
    labelType: 'barcode' | 'qrcode'
    showPrice?: boolean
    price?: number
    currencySymbol?: string
}

function SinglePrintLabel({
    sku,
    productName,
    labelType,
    showPrice = false,
    price,
    currencySymbol = '$',
}: SinglePrintLabelProps) {
    const barcodeRef = useRef<SVGSVGElement>(null)

    useEffect(() => {
        if (labelType === 'barcode' && barcodeRef.current) {
            try {
                JsBarcode(barcodeRef.current, sku, {
                    format: 'CODE128',
                    width: 1,
                    height: 25,
                    displayValue: false,
                    margin: 0,
                })
            } catch (e) {
                console.error('Barcode generation error:', e)
            }
        }
    }, [sku, labelType])

    return (
        <div style={{
            width: '50mm',
            height: '30mm',
            padding: '2mm',
            border: '1px dashed #ccc',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pageBreakInside: 'avoid',
            boxSizing: 'border-box',
            backgroundColor: 'white',
        }}>
            <div style={{
                fontSize: '9px',
                fontWeight: 'bold',
                textAlign: 'center',
                marginBottom: '2px',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
            }}>
                {productName}
            </div>

            {labelType === 'barcode' ? (
                <svg ref={barcodeRef} style={{ maxWidth: '45mm' }} />
            ) : (
                <QRCodeSVG value={sku} size={50} />
            )}

            <div style={{
                fontSize: '8px',
                color: '#666',
                marginTop: '2px',
            }}>
                {sku}
            </div>

            {showPrice && price !== undefined && (
                <div style={{
                    fontSize: '10px',
                    fontWeight: 'bold',
                }}>
                    {currencySymbol}{price.toFixed(2)}
                </div>
            )}
        </div>
    )
}

export default BarcodeLabel
