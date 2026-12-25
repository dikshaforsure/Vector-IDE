// The project preview runs in a srcdoc iframe, which inherits this policy. A script-src rule
// would therefore also block the user's own project code; the iframe's sandbox isolates it instead.
// Only the owner's portfolio (dikshaa.me) may show the app in a frame; every other site is refused.
const POLICY = "frame-ancestors https://dikshaa.me https://www.dikshaa.me; object-src 'none'; base-uri 'self'"

export const securityHeaders = (req, res, next) => {
    res.setHeader("Content-Security-Policy", POLICY)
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
