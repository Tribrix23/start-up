const countryByRegion:Record<string,string>={
 'ap-northeast-1':'jp','ap-northeast-2':'kr','ap-northeast-3':'jp',
 'ap-southeast-1':'sg','ap-southeast-2':'au','ap-southeast-4':'au',
 'us-east-1':'us','us-east-2':'us','us-west-1':'us','us-west-2':'us',
 'us-gov-east-1':'us','us-gov-west-1':'us',
 'eu-west-1':'ie','eu-west-2':'gb','eu-central-1':'de',
 'azure-eastus2':'us','azure-westus3':'us','azure-gwc':'de'
};

export function regionFlagPath(region:string|null|undefined):string{
 return `/flags/${countryByRegion[region??'']??'auto'}.svg`;
}
