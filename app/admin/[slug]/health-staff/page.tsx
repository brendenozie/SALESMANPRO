// page.tsx (Server Component)

import React from 'react';
import { StaffManagerClient } from './StaffManagerClient'; // Import the Client Component
import { cookies } from 'next/headers';
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';

// Define the Staff interface (can be moved to a shared types.ts)
interface Staff {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  profilePicture?: string;
  jobTitle: string;
  department: string;
  employmentStatus: 'ACTIVE' | 'ON_LEAVE' | 'TERMINATED';
  startDate?: string;
  createdAt: string;
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";;//process.env.NEXT_PUBLIC_API_URL || "/api";

// Server-side data fetching function
// This function will only run on the server.
async function getInitialStaffData(companyId: string, searchTerm: string, statusParam: string): Promise<Staff[]> {
  // NOTE: In a real Next.js app, you'd fetch directly here without the API route
  const cookieHeaders = (await cookies())?.toString() || '';
  
  try {
    // IMPORTANT: When fetching from a Server Component, use the full absolute URL 
    const response = await fetch(
      `${apiBaseUrl}/admin/staff?companyId=${companyId}&searchTerm=${encodeURIComponent(searchTerm)}${statusParam}`,
            {
              method: 'GET',
              headers: { 'Content-Type': 'application/json', Cookie: cookieHeaders }, // forward auth cookies if required
              next: { revalidate: 60 }, // cache for 60 seconds
            }
          );
          
          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to fetch staff members');
          }

          const dataRes = await response.json();
          const data: Staff[] = dataRes.data || [];
          return data;

  } catch (error) {
    // console.error("Server-side initial data fetch failed:", error);
    // Return an empty array on failure, or handle error display gracefully
    return [];
  }
}

interface Props {
  params:Promise<{ slug: string }>
}

export default async function AdminStaffPage({ params }: Props) {

    const { slug } = await params;
  
    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
  
    // Use the actual database ID for your API calls, ensuring consistency
    const companyId = company.id;

  // 1. Fetch data on the server
  const initialStaff = await getInitialStaffData(companyId, '', '');

  return (
    // Static layout and visual elements
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-red-50 dark:from-gray-900 dark:to-gray-800 p-8 font-inter">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-5xl font-extrabold text-gray-900 dark:text-white mb-6 drop-shadow-lg">
          Staff Management
        </h1>
        <p className="text-xl text-gray-700 dark:text-gray-300 mb-12">
          Manage all non-critical staff within the organisation.
        </p>

        {/* 2. Pass data and companyId to the Client Component for interactivity */}
        <StaffManagerClient initialStaff={initialStaff} companyId={companyId} />
      </div>
    </div>
  );
}

