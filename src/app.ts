import { initialApp } from 'src/initial'

initialApp()
    .finally(() => {
        console.log('Application is currently running.')
    })
    .catch((err) => {
        console.error('Failed to start application:', err)
        process.exit(1)
    })
