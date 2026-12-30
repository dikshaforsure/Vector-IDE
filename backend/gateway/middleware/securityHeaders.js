// The project preview runs in a srcdoc iframe, which inherits this policy. A script-src rule
// would therefore also block the user's own project code; the iframe's sandbox isolates it instead.
// Only the owner's portfolio (dikshaa.me) may show the app in a frame; every other site is refused.
const POLICY = "frame-ancestors https://dikshaa.me https://www.dikshaa.me; object-src 'none'; base-uri 'self'"

// Shared projects are written by strangers to the visitor. Their code can't replace the page inside the
// frame with another website or send forms to one, which is how a fake login page would work.
// No site may show them in a frame, not even the portfolio.
const SHARED_POLICY = `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com`

export const securityHeaders = (req, res, next) => {
    const shared = req.path.toLowerCase().startsWith("/p/")
    res.setHeader("Content-Security-Policy", shared ? SHARED_POLICY : POLICY)
    if (shared) {
        res.setHeader("X-Robots-Tag", "noindex")
        // Can't list allowed sites, so it is only for pages that no site may frame.
        res.setHeader("X-Frame-Options", "DENY")
    }
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin")
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    // Google's login popup must be able to talk back to this page.
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups")
    if (process.env.NODE_ENV === "production") {
        res.setHeader("Strict-Transport-Security", "max-age=31536000")
    }
    next()
}
