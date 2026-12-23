// Lets non-React code (the API client) talk to the page.
const bus = new EventTarget()

export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }))

export const on = (name, handler) => {
    const listener = (event) => handler(event.detail)
    bus.addEventListener(name, listener)
    return () => bus.removeEventListener(name, listener)
}
