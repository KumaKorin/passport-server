import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import axios from 'axios'

class MinecraftAPIClient {
    private minecraftApiUrl: string
    constructor() {
        this.minecraftApiUrl = 'https://api.minecraftservices.com/minecraft'
    }

    public async getProfile(identifier: 'uuid' | 'name', value: string) {
        const endpoint = `${this.minecraftApiUrl}/profile/lookup/${identifier}/${value}`

        const result = await axios.get(endpoint)
        if (result.status !== 200 || !result.data) {
            logger.error('util/minecraftAPIClient', 'Error fetching Minecraft profile', {
                identifier,
                value,
                status: result.status
            })
            return structuredReturn(false, result.status, 'Error fetching Minecraft profile')
        }
        return structuredReturn(
            true,
            200,
            'Minecraft profile fetched successfully',
            result.data as { id: string; name: string }
        )
    }

    public async getProfileRetry(
        identifier: 'uuid' | 'name',
        value: string,
        options?: { maxRetries?: number; retryDelay?: number }
    ) {
        if (!options) options = { maxRetries: 3, retryDelay: 1000 }
        if (!options.maxRetries) options.maxRetries = 3
        if (!options.retryDelay) options.retryDelay = 1000

        for (let i = 0; i < options.maxRetries; i++) {
            const result = await this.getProfile(identifier, value)
            if (result.status) {
                return result
            }
            if (i < options.maxRetries - 1) {
                await new Promise((resolve) => setTimeout(resolve, options.retryDelay))
            }
        }
        return structuredReturn(false, 500, 'Failed to fetch Minecraft profile after retries')
    }
}

export const minecraftAPIClient = new MinecraftAPIClient()
