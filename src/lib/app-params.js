import { getAccessToken } from '@base44/sdk';

const isNode = typeof window === 'undefined';

const isClearAccessTokenRequested = () =>
	!isNode && new URLSearchParams(window.location.search).get("clear_access_token") === 'true';

const clearStoredAccessToken = () => {
	window.localStorage.removeItem('base44_access_token');
	window.localStorage.removeItem('token');
}

// A provider (Google / Microsoft / Apple) hands its session token back in the
// URL, and the SDK strips it from the address as soon as the token is read.
// That happens before any page renders, so the fact that one arrived has to be
// noted here or the page can never tell it just came back from a provider.
const arrivedWithToken = () => {
	if (isNode) return false;
	try {
		return (
			new URLSearchParams(window.location.search).has("access_token") ||
			(window.location.hash || "").includes("access_token")
		);
	} catch {
		return false;
	}
};

const getAppParams = () => {
	if (isClearAccessTokenRequested()) {
		clearStoredAccessToken();
	}
	const providerReturn = arrivedWithToken();
	return {
		appId: import.meta.env.VITE_BASE44_APP_ID,
		token: getAccessToken(),
		providerReturn,
		functionsVersion: import.meta.env.VITE_BASE44_FUNCTIONS_VERSION,
		appBaseUrl: import.meta.env.VITE_BASE44_APP_BASE_URL,
	}
}


export const appParams = {
	...getAppParams()
}