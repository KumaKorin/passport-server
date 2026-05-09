// TODO: 当前版本的 SiteOptions 还未实现，当前仅定义了 Option 结构，后续会使用类型体操推断 Key 和 Value 的类型，并实施 SiteOptions 的接口

type SiteOptionItemType<T> = {
    __passportOptionType: true
    payload: T
}

export interface SiteOptions {
    site: {
        brand: {
            title: SiteOptionItemType<string>
            description: SiteOptionItemType<string>
            logoUrl: SiteOptionItemType<string>
            announcement: SiteOptionItemType<string>
        }
        account: {
            allowRegistrationDirectly: SiteOptionItemType<boolean>
        }
    }
}
