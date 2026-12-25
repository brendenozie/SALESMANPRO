import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  XMarkIcon,
  BookOpenIcon,
  UserIcon,
  BuildingOffice2Icon,
  StarIcon,
  TagIcon,
  PhotoIcon,
  Bars3BottomLeftIcon,
  HashtagIcon,
  CreditCardIcon, // New icon for credits
} from '@heroicons/react/24/outline';
import CourseInfoFields from '@/components/admin/courses/CourseInfoFields';
import { cleanCourseInfo } from '@/lib/lms/courseInfo';

const loader = ({ src, width, quality }: { src: string; width: number; quality?: number }) => `${src}?w=${width}&q=${quality || 75}`;

// Assuming types are imported from CoursesClient.tsx
// Re-defining here for self-containment of the immersive, but in a real app
// these would be imported from a shared types file or directly from CoursesClient.
export type AcademicLevelOption = {
  id: string;
  name: string;
  sortOrder?: number;
};

export type EducatorOption = {
  id: string;
  name: string;
  email: string;
};

// NEW: Type for educators in CourseType, including role
export type CourseEducator = {
  id: string;
  name: string;
  email?: string;
  roleInCourse?: string | null;
}

export type DepartmentOption = {
  id: string;
  name: string;
};

export type CourseType = {
  id: string;
  title: string;
  description?: string;
  imageUrl?: string;
  credits?: number | null; // NEW
  code: string; // NEW: Required unique code
  rating?: number | null;
  price?: number | null;
  status?: string | null;
  isPublicStorefront?: boolean;
  duration?: string | null;
  publicInfo?: any;
  totalLessons: number;
  studentsEnrolled: number;
  companyId: string;
  departmentId?: string | null;
  departmentName?: string;
  academicLevels: AcademicLevelOption[];
  educators: CourseEducator[]; // NEW: Array of assigned educators with roles
  createdAt: string;
  updatedAt: string;
};

interface CourseFormModalProps {
  isOpen: boolean; // Added isOpen prop for modal control
  courseData?: CourseType | null;
  onClose: () => void;
  // Updated onSave signature to match the new CourseType and expected payload
  onSave: (data: Omit<CourseType, 'id' | 'totalLessons' | 'studentsEnrolled' | 'createdAt' | 'updatedAt' | 'departmentName' | 'academicLevels' | 'educators'> & { id?: string; academicLevelIds?: string[] | null; educatorIds?: string[] | null; }) => Promise<void>;
  isLoading: boolean;
  companyId: string;
  allEducators: EducatorOption[];
  allDepartments: DepartmentOption[];
  allAcademicLevels: AcademicLevelOption[];
  isOnlineCourses?: boolean;
  categories?: Array<{ id: string; name: string }>;
  currency?: string;
}

const CourseFormModal: React.FC<CourseFormModalProps> = ({ isOpen, courseData, onClose, onSave, isLoading, companyId, allEducators, allDepartments, allAcademicLevels, isOnlineCourses = false, currency = "KES", categories = [] }) => {
  const [formData, setFormData] = useState({
    id: courseData?.id || '',
    title: courseData?.title || '',
    description: courseData?.description || '',
    imageUrl: courseData?.imageUrl || '',
    code: courseData?.code || '',
    credits: courseData?.credits || 0,
    rating: courseData?.rating || 0,
    price: courseData?.price ?? 0,
    status: courseData?.status || 'DRAFT',
    isPublicStorefront: courseData?.isPublicStorefront ?? true,
    departmentId: courseData?.departmentId || '',
    academicLevelIds: courseData?.academicLevels.map(al => al.id) || [],
    educatorIds: courseData?.educators.map(edu => edu.id) || [],
  });

  // Effect to update form data when courseData changes (for editing)
  useEffect(() => {
    if (courseData) {
      setFormData({
        id: courseData.id,
        title: courseData.title,
        description: courseData.description || '',
        imageUrl: courseData.imageUrl || '',
        code: courseData.code,
        credits: courseData.credits || 0,
        rating: courseData.rating || 0,
        price: courseData.price ?? 0,
        status: courseData.status || 'DRAFT',
        isPublicStorefront: courseData.isPublicStorefront ?? true,
        departmentId: courseData.departmentId || '',
        academicLevelIds: courseData.academicLevels.map(al => al.id),
        educatorIds: courseData.educators.map(edu => edu.id),
      });
    } else {
      // Reset form for new course
      setFormData({
        id: '', title: '', description: '', imageUrl: '', code: '', credits: 0, rating: 0, price: 0, status: 'DRAFT', isPublicStorefront: true, departmentId: '', academicLevelIds: [], educatorIds: []
      });
    }
  }, [courseData]);

  const [duration, setDuration] = useState(courseData?.duration || '');
  const [info, setInfo] = useState(() => cleanCourseInfo(courseData?.publicInfo));
  useEffect(() => { setDuration(courseData?.duration || ''); setInfo(cleanCourseInfo(courseData?.publicInfo)); }, [courseData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const target = e.target as HTMLInputElement;
    const { name, value, type } = target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox'
        ? target.checked
        : (name === 'rating' || name === 'credits' || name === 'price')
        ? parseFloat(value) || 0
        : value,
    }));
  };

  const handleAcademicLevelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, checked } = e.target;
    setFormData(prev => {
      const currentLevels = new Set(prev.academicLevelIds);
      if (checked) {
        currentLevels.add(value);
      } else {
        currentLevels.delete(value);
      }
      return { ...prev, academicLevelIds: Array.from(currentLevels) };
    });
  };

  // NEW: Handle multiple educator selection
  const handleEducatorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, checked } = e.target;
    setFormData(prev => {
      const currentEducators = new Set(prev.educatorIds);
      if (checked) {
        currentEducators.add(value);
      } else {
        currentEducators.delete(value);
      }
      return { ...prev, educatorIds: Array.from(currentEducators) };
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const payload: any = {
      ...formData,
      companyId,
      departmentId: formData.departmentId === '' ? null : formData.departmentId, // Send null if empty string
      academicLevelIds: formData.academicLevelIds.length === 0 ? null : formData.academicLevelIds, // Send null if empty array
      educatorIds: formData.educatorIds.length === 0 ? null : formData.educatorIds, // NEW: Send null if empty array
    };

    // Remove id from payload if it's a new course creation
    if (!courseData) {
      delete payload.id;
    }

    // Ensure rating, price and credits are numbers, even if 0
    payload.rating = parseFloat(payload.rating) || 0;
    payload.credits = parseFloat(payload.credits) || 0;
    payload.price = parseFloat(payload.price) || 0;
    if (isOnlineCourses) {
      payload.courseType = "ONLINE_COURSE";
      payload.duration = duration;
      payload.publicInfo = info;
      payload.educatorIds = formData.educatorIds; // an empty list removes the last instructor
      delete payload.rating; // learners' reviews set it
    }

    await onSave(payload);
  };

  // Only render the modal if isOpen is true
  if (!isOpen) return null;

  const defaultCourseImage = `https://placehold.co/100x100/E0F2F7/0288D1?text=${formData.title?.charAt(0) || 'C'}`;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-2xl transform transition-all duration-300 scale-100 opacity-100 relative max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-2 rounded-full transition-colors duration-200"
          title="Close"
        >
          <XMarkIcon className="h-6 w-6" />
        </button>

        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-6 border-b pb-4 border-slate-200 dark:border-slate-800">
          {courseData ? `Edit Course: ${courseData.title}` : 'Add New Course'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Course Details */}
          <div className="bg-slate-50 dark:bg-slate-800/50 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
              <BookOpenIcon className="h-6 w-6 text-indigo-500" /> Course Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Course Title <span className="text-red-500">*</span></label>
                <input type="text" name="title" id="title" value={formData.title} onChange={handleChange} required
                  className="mt-1 block w-full px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base" />
              </div>
              <div>
                <label htmlFor="code" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Course Code <span className="text-red-500">*</span></label>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <HashtagIcon className="h-5 w-5 text-slate-400" />
                  </div>
                  <input type="text" name="code" id="code" value={formData.code} onChange={handleChange} required
                    className="block w-full pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base" />
                </div>
              </div>
              {isOnlineCourses ? (
                <>
                  <div>
                    <label htmlFor="price" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Course Price ({currency})</label>
                    <input type="number" name="price" id="price" value={formData.price} onChange={handleChange} step="1" min="0"
                      className="mt-1 block w-full px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base" />
                  </div>
                  <div>
                    <label htmlFor="status" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Publish Status</label>
                    <select name="status" id="status" value={formData.status} onChange={handleChange}
                      className="mt-1 block w-full px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base">
                      <option value="DRAFT">Draft</option>
                      <option value="PUBLISHED">Published</option>
                      <option value="ARCHIVED">Archived</option>
                    </select>
                  </div>
                </>
              ) : (
                <div>
                  <label htmlFor="credits" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Credits</label>
                  <div className="relative mt-1">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <CreditCardIcon className="h-5 w-5 text-slate-400" />
                    </div>
                    <input type="number" name="credits" id="credits" value={formData.credits || ''} onChange={handleChange} step="0.5" min="0"
                      className="block w-full pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base" />
                  </div>
                </div>
              )}
              {!isOnlineCourses && <div>
                <label htmlFor="rating" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Rating (0.0 - 5.0)</label>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <StarIcon className="h-5 w-5 text-slate-400" />
                  </div>
                  <input type="number" name="rating" id="rating" value={formData.rating} onChange={handleChange} step="0.1" min="0" max="5"
                    className="block w-full pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base" />
                </div>
              </div>}
              {isOnlineCourses && (
                <div className="flex items-center pt-6">
                  <input
                    id="isPublicStorefront"
                    name="isPublicStorefront"
                    type="checkbox"
                    checked={Boolean(formData.isPublicStorefront)}
                    onChange={handleChange}
                    className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 rounded"
                  />
                  <label htmlFor="isPublicStorefront" className="ml-2 block text-sm text-slate-800 dark:text-slate-200">
                    Visible on public course storefront
                  </label>
                </div>
              )}
              <div className="md:col-span-2">
                <label htmlFor="description" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea name="description" id="description" value={formData.description} onChange={handleChange} rows={3}
                  className="mt-1 block w-full px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base"></textarea>
              </div>
              <div className="md:col-span-2 flex items-center gap-4">
                <div className="flex-shrink-0">
                  <Image
                    className="h-20 w-20 rounded-lg object-cover border-2 border-indigo-200 dark:border-indigo-800 shadow-md"
                    src={formData.imageUrl || defaultCourseImage}
                    alt="Course Image Preview"
                    width={80}
                    height={80}
                    loader={loader}
                    onError={(e) => {
                      (e.target as HTMLImageElement).onerror = null;
                      (e.target as HTMLImageElement).src = defaultCourseImage;
                    }}
                  />
                </div>
                <div className="flex-grow">
                  <label htmlFor="imageUrl" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Image URL</label>
                  <input type="url" name="imageUrl" id="imageUrl" value={formData.imageUrl} onChange={handleChange}
                    placeholder="https://example.com/course.jpg"
                    className="mt-1 block w-full px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base" />
                </div>
              </div>
            </div>
          </div>

          {/* Department (School only) */}
          {isOnlineCourses && <CourseInfoFields info={info} onChange={setInfo} duration={duration} onDuration={setDuration} categories={categories} />}

          {!isOnlineCourses && (
            <div className="bg-slate-50 dark:bg-slate-800/50 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
                <BuildingOffice2Icon className="h-6 w-6 text-blue-500" /> Department
              </h3>
              <div className="relative mt-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <BuildingOffice2Icon className="h-5 w-5 text-slate-400" />
                </div>
                <label htmlFor="departmentId" className="sr-only">Select Department</label>
                <select name="departmentId" id="departmentId" value={formData.departmentId} onChange={handleChange}
                  className="block w-full pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-700 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-base bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                  <option value="">-- Select Department (Optional) --</option>
                  {allDepartments.map(department => (
                    <option key={department.id} value={department.id}>{department.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Assigned Instructors / Educators */}
          <div className="bg-slate-50 dark:bg-slate-800/50 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
              <UserIcon className="h-6 w-6 text-green-500" /> {isOnlineCourses ? 'Assigned Instructors' : 'Assigned Educators'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto p-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
              {allEducators.length > 0 ? allEducators.map(educator => (
                <div key={educator.id} className="flex items-center">
                  <input
                    id={`educator-${educator.id}`}
                    name="educatorIds"
                    type="checkbox"
                    value={educator.id}
                    checked={formData.educatorIds.includes(educator.id)}
                    onChange={handleEducatorChange}
                    className="h-4 w-4 text-green-600 focus:ring-green-500 border-slate-300 dark:border-slate-700 rounded"
                  />
                  <label htmlFor={`educator-${educator.id}`} className="ml-2 block text-sm text-slate-900 dark:text-slate-200">
                    {educator.name} ({educator.email})
                  </label>
                </div>
              )) : (
                <p className="text-sm text-slate-500 dark:text-slate-400 col-span-2">No {isOnlineCourses ? 'instructors' : 'educators'} available. Please add them first.</p>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Select all {isOnlineCourses ? 'instructors' : 'educators'} assigned to this course.</p>
          </div>

          {/* Academic Level Assignments (School only) */}
          {!isOnlineCourses && (
            <div className="bg-slate-50 dark:bg-slate-800/50 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
                <TagIcon className="h-6 w-6 text-purple-500" /> Applicable Academic Levels
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto p-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
                {allAcademicLevels.length > 0 ? allAcademicLevels
                  .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
                  .map(level => (
                    <div key={level.id} className="flex items-center">
                      <input
                        id={`level-${level.id}`}
                        name="academicLevelIds"
                        type="checkbox"
                        value={level.id}
                        checked={formData.academicLevelIds.includes(level.id)}
                        onChange={handleAcademicLevelChange}
                        className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 rounded"
                      />
                      <label htmlFor={`level-${level.id}`} className="ml-2 block text-sm text-slate-900 dark:text-slate-200">
                        {level.name}
                      </label>
                    </div>
                  )) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400 col-span-2">No academic levels available. Please add them first.</p>
                  )}
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Select all academic levels this course is applicable to.</p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 border border-slate-300 dark:border-slate-700 rounded-lg text-base font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-3 bg-indigo-600 border border-transparent rounded-lg text-base font-medium text-white shadow-md hover:bg-indigo-700 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 flex items-center justify-center gap-2"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Saving...
                </>
              ) : (courseData ? 'Save Changes' : 'Add Course')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CourseFormModal;
