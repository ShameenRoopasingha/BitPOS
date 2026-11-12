declare global {
    namespace JSX {
        interface IntrinsicElements {
            [elemName: string]: any;
        }
    }
}

// Add these to help with React 18 component return types if TSDK fix takes time to apply
declare namespace React {
    interface FunctionComponent<P = {}> {
        (props: P, context?: any): any;
    }
    interface ForwardRefExoticComponent<P> {
        (props: P, context?: any): any;
    }
}
