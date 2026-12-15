import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/shared/api/queryKeys';
import { orgApi } from './api';

export function useOrg() {
  return useQuery({
    queryKey: queryKeys.org,
    queryFn: async () => {
      const response = await orgApi.get();
      return response.data;
    },
  });
}
