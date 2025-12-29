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
}

export const minecraftAPIClient = new MinecraftAPIClient()
