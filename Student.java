public class Student extends User {

    private String department;
    private Integer yearOfStudy;

    public Student() {
    }

    public Student(String userId, String displayName,
                   String department, Integer yearOfStudy) {

        super(userId, displayName);

        this.department = department;
        this.yearOfStudy = yearOfStudy;
    }

    public String getDepartment() {
        return department;
    }

    public Integer getYearOfStudy() {
        return yearOfStudy;
    }

    public void setDepartment(String department) {
        this.department = department;
    }

    public void setYearOfStudy(Integer yearOfStudy) {
        this.yearOfStudy = yearOfStudy;
    }
}
