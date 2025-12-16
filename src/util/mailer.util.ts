import { cache } from '@repo/cache.repo'
import { isEmail, structuredReturn } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'
import nodemailer from 'nodemailer'

const transportConfig = {
    host: appConfig('SMTP_HOST', 'string', '') as string,
    port: appConfig('SMTP_PORT', 'number', 465) as number,
    auth: {
        user: appConfig('SMTP_USER', 'string', 'user@example.com') as string,
        pass: appConfig('SMTP_PASSWD', 'string', 'password') as string
    },
    secure: true,
    requireTLS: false
}

const mailSenderName = appConfig('SMTP_SENDER_NAME', 'string', 'Passport')

const mailSecureConfig = (appConfig('SMTP_SECURE', 'string', 'none') as string).toLowerCase()

if (mailSecureConfig === 'none') {
    transportConfig.secure = false
    logger.warn(
        'util/mailer',
        'APP_SMTP_SECURE is currently NONE !\nSMTP connection is not secure, please make sure APP_SMTP_SECURE is TLS or SSL'
    )
} else if (mailSecureConfig === 'tls') {
    transportConfig.requireTLS = true
    transportConfig.secure = false
}

const transporter = nodemailer.createTransport(transportConfig)

transporter.verify((error) => {
    if (error) {
        logger.error('util/mailer', 'SMTP Connection Error', error)
    } else {
        logger.info('util/mailer', 'SMTP Server is ready to take our messages')
    }
})

export const sendEmail = async (to: string, subject: string, html: string, ignoreCooldown: boolean = false) => {
    const sendCheck = await isEmailCanSend(to)
    if (!sendCheck.status && !ignoreCooldown) return structuredReturn(false, sendCheck.code, sendCheck.message)

    try {
        cache.insertCache(`mail:cooldown:${to.toLowerCase()}`, 'true', 30)
        const result = await transporter.sendMail({
            to,
            from: `"${mailSenderName}" <${transportConfig.auth.user}>`,
            subject,
            html
        })

        if (result.accepted && result.accepted.length > 0)
            return structuredReturn(true, 200, 'Email was sent successfully', result)

        return structuredReturn(false, 500, 'Internal error')
    } catch (err) {
        logger.error('util/mailer', 'Failed to send emails', err)
        return structuredReturn(false, 500, 'Failed to send email')
    }
}

export const isEmailCanSend = async (email: string) => {
    try {
        const emailCheck = isEmail(email)
        if (!emailCheck.status) return structuredReturn(false, 400, 'Invalid Email')

        const emailCoolingDown = await cache.readCache(`mail:cooldown:${email.toLowerCase()}`)
        if (emailCoolingDown === 'true') return structuredReturn(false, 429, 'Too many requests')

        return structuredReturn(true, 200, 'Email can be sent')
    } catch (err) {
        logger.error('util/mailer', 'Failed to check email sending status', err)
        return structuredReturn(false, 500, 'Failed to check email sending status')
    }
}
