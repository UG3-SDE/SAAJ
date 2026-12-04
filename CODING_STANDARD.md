# UKH Connect – Coding Standard

## Code (Product Standard)

- We use `UpperCamelCase` for class names, like `ClubMembership`. The file name must match the class name exactly, including capital letters.
- We use `lowerCamelCase` for methods and variables. Method names should explain what they do, like `joinClub()`. Variable names should explain what they hold, like `studentId`.
- We use `Long` for internal IDs, like `clubId` and `studentId`. We use `int` for counts, like the number of members or available seats.
- We give important limits a name, like `MIN_CAPACITY`, so everyone knows what the number means. Constants use `UPPER_SNAKE_CASE`.
- We use four spaces for indentation in new Java code. We keep `if` statements simple and avoid nesting them more than two levels deep.
- We check all inputs before saving an edit. For example, if the new venue is empty, the group should keep its original topic and venue.
- We keep each part responsible for its own job. Models hold the data and its rules, services handle actions like joining a club, repositories store and find records, and controllers handle web requests.
- We check permissions in the backend. For example, when someone tries to edit a group, the service checks that they are the organizer.
- We use Javadoc to explain each public class and method. If a method can reject an action, we explain when that happens.

## Git (Process Standard)

- We work on a feature branch and merge changes into `main` through a reviewed pull request.
- We use clear branch names like `feature/announcement`. If we are fixing something from a review, we push the fix to the same branch so it appears in the same pull request.
- We keep each commit focused on one change. The message starts with a verb and says what changed, like `Fix announcement ID types` or `Update club membership checks`.
- Before merging Java changes, we compile the classes together and test the feature. For example, joining a club should work the first time and be blocked the second time.
- In the pull request, we explain what we changed and what we tested. A teammate reviews the final changes before we merge.

## Team Agreement

All five team members will review these standards and agree on any changes together.

Team members:

- Sina – Scrum Master
- Ahmed – Product Owner
- Jenyar – Technical Lead
- Aland – Developer
- Arman – Developer

--DISCLAIMER--
AI has been used to refine our idea and words to make it more clear
