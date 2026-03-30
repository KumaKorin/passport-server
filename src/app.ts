import { bootstrapPassport } from 'src/bootstrap'

bootstrapPassport()
    .catch((err) => {
        console.error('Failed to start application:', err)
        process.exit(1)
    })
    .finally(() => {
        console.log('Application is currently running.')
    })
