import { appConfig } from '@util/getConfig.util'

const endpoint = appConfig('MCAVATAR_URL', 'string', 'https://api.miaomc.cn/mcavatar/mchead?player={uuid}') as string

export const getPlayerAvatarUrl = (uuid: string) => {
    return endpoint.replace('{uuid}', uuid)
}
