import { apiRequest } from './apiClient'

export async function login(email, password) {
    return await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false
    })
}

export async function register(username, email, password, accepted_terms = true, fecha_nacimiento = '') {
    return await apiRequest('/api/auth/register', {
        method: 'POST',
        body: { username, email, password, accepted_terms, fecha_nacimiento },
        auth: false
    })
}

export async function acceptLegalTerms() {
    return await apiRequest('/api/users/me/legal-acceptance', { method: 'POST' })
}

export async function rejectLegalTerms() {
    return await apiRequest('/api/users/me/legal-rejection', { method: 'POST' })
}

export async function deleteMyAccount(confirmation_phrase) {
    return await apiRequest('/api/users/me', {
        method: 'DELETE',
        body: { confirmation_phrase }
    })
}

export async function logoutAllSessions() {
    return await apiRequest('/api/auth/logout-all', {
        method: 'POST'
    })
}

export async function verifyEmail(verification_token) {
    return await apiRequest('/api/auth/verify', {
        method: 'POST',
        body: { verification_token },
        auth: false
    })
}

export async function requestPasswordReset(email) {
    return await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
        auth: false
    })
}

export async function resetPassword(reset_token, password) {
    return await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { reset_token, password },
        auth: false
    })
}

export async function resendVerificationEmail(email) {
    return await apiRequest('/api/auth/verify-email/resend', {
        method: 'POST',
        body: { email },
        auth: false
    })
}
