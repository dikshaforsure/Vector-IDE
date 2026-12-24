import { Component } from 'react'

// Without this, one rendering error would leave a blank page.
class ErrorBoundary extends Component {
    state = { failed: false }

    static getDerivedStateFromError() {
        return { failed: true }
    }

    render() {
        if (!this.state.failed) return this.props.children
        return (
            <div className='flex h-screen flex-col items-center justify-center gap-4 bg-[#0a0a0c] text-center text-zinc-300'>
                <p>This page ran into a problem.</p>
                <button onClick={() => window.location.assign("/")} className='rounded-lg bg-white px-4 py-2 text-sm font-medium text-zinc-900'>
                    Go to your projects
                </button>
            </div>
        )
    }
}

export default ErrorBoundary
